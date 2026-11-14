
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email,'@',1)), NEW.email);
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  name text NOT NULL,
  device_code text NOT NULL UNIQUE DEFAULT lpad((floor(random()*1000000000))::bigint::text, 9, '0'),
  os text NOT NULL CHECK (os IN ('android','windows','web','other')),
  model text,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX devices_owner_idx ON public.devices(owner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.devices TO authenticated;
GRANT ALL ON public.devices TO service_role;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner all devices" ON public.devices FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE TABLE public.device_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  grantee_id uuid NOT NULL,
  grantee_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX device_permissions_device_idx ON public.device_permissions(device_id);
GRANT SELECT, UPDATE ON public.device_permissions TO authenticated;
GRANT ALL ON public.device_permissions TO service_role;
ALTER TABLE public.device_permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "perm read" ON public.device_permissions FOR SELECT TO authenticated USING (owner_id = auth.uid() OR grantee_id = auth.uid());
CREATE POLICY "perm owner revoke" ON public.device_permissions FOR UPDATE TO authenticated USING (owner_id = auth.uid());

CREATE TABLE public.session_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  requester_id uuid NOT NULL,
  requester_email text,
  device_name text,
  connection_code text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','expired','cancelled')),
  session_id uuid,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);
CREATE INDEX session_requests_owner_idx ON public.session_requests(owner_id, status);
CREATE INDEX session_requests_requester_idx ON public.session_requests(requester_id, created_at);
GRANT SELECT ON public.session_requests TO authenticated;
GRANT ALL ON public.session_requests TO service_role;
ALTER TABLE public.session_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "req read" ON public.session_requests FOR SELECT TO authenticated USING (owner_id = auth.uid() OR requester_id = auth.uid());

CREATE TABLE public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES public.session_requests(id) ON DELETE SET NULL,
  device_id uuid NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  requester_id uuid NOT NULL,
  device_name text,
  requester_email text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended','expired')),
  session_token text NOT NULL DEFAULT encode(gen_random_bytes(24),'hex'),
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '1 hour',
  ended_at timestamptz,
  ended_by uuid
);
CREATE INDEX sessions_device_idx ON public.sessions(device_id);
CREATE INDEX sessions_users_idx ON public.sessions(owner_id, requester_id, status);
GRANT SELECT ON public.sessions TO authenticated;
GRANT ALL ON public.sessions TO service_role;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "session read" ON public.sessions FOR SELECT TO authenticated USING (owner_id = auth.uid() OR requester_id = auth.uid());

CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_logs_user_idx ON public.activity_logs(user_id, created_at DESC);
GRANT SELECT ON public.activity_logs TO authenticated;
GRANT ALL ON public.activity_logs TO service_role;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own logs" ON public.activity_logs FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.log_activity(p_user uuid, p_action text, p_details jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.activity_logs(user_id, action, details) VALUES (p_user, p_action, COALESCE(p_details,'{}'::jsonb));
$$;
REVOKE EXECUTE ON FUNCTION public.log_activity(uuid,text,jsonb) FROM PUBLIC, anon, authenticated;

-- Expire stale rows (called by RPCs)
CREATE OR REPLACE FUNCTION public.expire_stale() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.session_requests SET status='expired' WHERE status='pending' AND expires_at < now();
  UPDATE public.sessions SET status='expired', ended_at=now() WHERE status='active' AND expires_at < now();
$$;

CREATE OR REPLACE FUNCTION public.request_connection(p_device_code text) RETURNS public.session_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.devices; r public.session_requests; uid uuid := auth.uid(); recent int; em text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Autenticação obrigatória'; END IF;
  PERFORM public.expire_stale();
  SELECT count(*) INTO recent FROM public.session_requests WHERE requester_id = uid AND created_at > now() - interval '10 minutes';
  IF recent >= 5 THEN
    PERFORM public.log_activity(uid,'request.rate_limited',jsonb_build_object('device_code',p_device_code));
    RAISE EXCEPTION 'Muitas tentativas. Aguarde alguns minutos.';
  END IF;
  SELECT * INTO d FROM public.devices WHERE device_code = regexp_replace(p_device_code,'\D','','g') AND revoked_at IS NULL;
  IF d.id IS NULL THEN
    PERFORM public.log_activity(uid,'request.invalid_device',jsonb_build_object('device_code',p_device_code));
    RAISE EXCEPTION 'Dispositivo não encontrado';
  END IF;
  SELECT email INTO em FROM auth.users WHERE id = uid;
  INSERT INTO public.session_requests(device_id, owner_id, requester_id, requester_email, device_name, connection_code)
  VALUES (d.id, d.owner_id, uid, em, d.name, lpad((floor(random()*1000000))::int::text, 6, '0'))
  RETURNING * INTO r;
  PERFORM public.log_activity(uid,'request.sent',jsonb_build_object('device',d.name,'request_id',r.id));
  PERFORM public.log_activity(d.owner_id,'request.received',jsonb_build_object('device',d.name,'from',em,'request_id',r.id));
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.respond_request(p_request_id uuid, p_accept boolean) RETURNS public.session_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.session_requests; s public.sessions; uid uuid := auth.uid();
BEGIN
  PERFORM public.expire_stale();
  SELECT * INTO r FROM public.session_requests WHERE id = p_request_id FOR UPDATE;
  IF r.id IS NULL OR r.owner_id <> uid THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Solicitação não está mais pendente (%)', r.status; END IF;
  IF p_accept THEN
    INSERT INTO public.sessions(request_id, device_id, owner_id, requester_id, device_name, requester_email)
    VALUES (r.id, r.device_id, r.owner_id, r.requester_id, r.device_name, r.requester_email) RETURNING * INTO s;
    UPDATE public.session_requests SET status='accepted', session_id=s.id, responded_at=now() WHERE id=r.id RETURNING * INTO r;
    PERFORM public.log_activity(uid,'session.authorized',jsonb_build_object('device',r.device_name,'to',r.requester_email,'session_id',s.id));
    PERFORM public.log_activity(r.requester_id,'session.started',jsonb_build_object('device',r.device_name,'session_id',s.id));
  ELSE
    UPDATE public.session_requests SET status='rejected', responded_at=now() WHERE id=r.id RETURNING * INTO r;
    PERFORM public.log_activity(uid,'request.rejected',jsonb_build_object('device',r.device_name,'from',r.requester_email));
    PERFORM public.log_activity(r.requester_id,'request.denied',jsonb_build_object('device',r.device_name));
  END IF;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_request(p_request_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.session_requests SET status='cancelled', responded_at=now()
  WHERE id=p_request_id AND requester_id=auth.uid() AND status='pending';
  IF FOUND THEN PERFORM public.log_activity(auth.uid(),'request.cancelled',jsonb_build_object('request_id',p_request_id)); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.end_session(p_session_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.sessions; uid uuid := auth.uid();
BEGIN
  SELECT * INTO s FROM public.sessions WHERE id=p_session_id;
  IF s.id IS NULL OR (s.owner_id <> uid AND s.requester_id <> uid) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  UPDATE public.sessions SET status='ended', ended_at=now(), ended_by=uid WHERE id=s.id AND status='active';
  PERFORM public.log_activity(s.owner_id,'session.ended',jsonb_build_object('device',s.device_name,'session_id',s.id));
  IF s.requester_id <> s.owner_id THEN PERFORM public.log_activity(s.requester_id,'session.ended',jsonb_build_object('device',s.device_name,'session_id',s.id)); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.revoke_device(p_device_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.devices;
BEGIN
  SELECT * INTO d FROM public.devices WHERE id=p_device_id AND owner_id=auth.uid();
  IF d.id IS NULL THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  UPDATE public.devices SET revoked_at=now() WHERE id=d.id;
  UPDATE public.device_permissions SET revoked_at=now() WHERE device_id=d.id AND revoked_at IS NULL;
  UPDATE public.sessions SET status='ended', ended_at=now(), ended_by=auth.uid() WHERE device_id=d.id AND status='active';
  UPDATE public.session_requests SET status='cancelled' WHERE device_id=d.id AND status='pending';
  PERFORM public.log_activity(auth.uid(),'device.revoked',jsonb_build_object('device',d.name));
END $$;

-- Heartbeat for native agents (Android/Windows) to report presence
CREATE OR REPLACE FUNCTION public.device_heartbeat(p_device_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.devices SET last_seen_at=now() WHERE id=p_device_id AND owner_id=auth.uid() AND revoked_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.log_device_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP='INSERT' THEN PERFORM public.log_activity(NEW.owner_id,'device.added',jsonb_build_object('device',NEW.name,'os',NEW.os));
  ELSIF TG_OP='DELETE' THEN PERFORM public.log_activity(OLD.owner_id,'device.removed',jsonb_build_object('device',OLD.name)); RETURN OLD;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER devices_log AFTER INSERT OR DELETE ON public.devices FOR EACH ROW EXECUTE FUNCTION public.log_device_event();

REVOKE EXECUTE ON FUNCTION public.expire_stale() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.request_connection(text), public.respond_request(uuid,boolean), public.cancel_request(uuid), public.end_session(uuid), public.revoke_device(uuid), public.device_heartbeat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_connection(text), public.respond_request(uuid,boolean), public.cancel_request(uuid), public.end_session(uuid), public.revoke_device(uuid), public.device_heartbeat(uuid), public.expire_stale() TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.session_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.devices;
