export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string;
          created_at: string;
          details: Json;
          id: string;
          user_id: string;
        };
        Insert: {
          action: string;
          created_at?: string;
          details?: Json;
          id?: string;
          user_id: string;
        };
        Update: {
          action?: string;
          created_at?: string;
          details?: Json;
          id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      device_permissions: {
        Row: {
          created_at: string;
          device_id: string;
          grantee_email: string | null;
          grantee_id: string;
          id: string;
          owner_id: string;
          revoked_at: string | null;
        };
        Insert: {
          created_at?: string;
          device_id: string;
          grantee_email?: string | null;
          grantee_id: string;
          id?: string;
          owner_id: string;
          revoked_at?: string | null;
        };
        Update: {
          created_at?: string;
          device_id?: string;
          grantee_email?: string | null;
          grantee_id?: string;
          id?: string;
          owner_id?: string;
          revoked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "device_permissions_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "devices";
            referencedColumns: ["id"];
          },
        ];
      };
      devices: {
        Row: {
          created_at: string;
          device_code: string;
          id: string;
          last_seen_at: string | null;
          model: string | null;
          name: string;
          os: string;
          owner_id: string;
          revoked_at: string | null;
        };
        Insert: {
          created_at?: string;
          device_code?: string;
          id?: string;
          last_seen_at?: string | null;
          model?: string | null;
          name: string;
          os: string;
          owner_id: string;
          revoked_at?: string | null;
        };
        Update: {
          created_at?: string;
          device_code?: string;
          id?: string;
          last_seen_at?: string | null;
          model?: string | null;
          name?: string;
          os?: string;
          owner_id?: string;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          email: string | null;
          id: string;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          email?: string | null;
          id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          email?: string | null;
          id?: string;
        };
        Relationships: [];
      };
      session_requests: {
        Row: {
          connection_code: string;
          created_at: string;
          device_id: string;
          device_name: string | null;
          expires_at: string;
          id: string;
          owner_id: string;
          requester_email: string | null;
          requester_id: string;
          responded_at: string | null;
          session_id: string | null;
          status: string;
        };
        Insert: {
          connection_code: string;
          created_at?: string;
          device_id: string;
          device_name?: string | null;
          expires_at?: string;
          id?: string;
          owner_id: string;
          requester_email?: string | null;
          requester_id: string;
          responded_at?: string | null;
          session_id?: string | null;
          status?: string;
        };
        Update: {
          connection_code?: string;
          created_at?: string;
          device_id?: string;
          device_name?: string | null;
          expires_at?: string;
          id?: string;
          owner_id?: string;
          requester_email?: string | null;
          requester_id?: string;
          responded_at?: string | null;
          session_id?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_requests_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "devices";
            referencedColumns: ["id"];
          },
        ];
      };
      sessions: {
        Row: {
          device_id: string;
          device_name: string | null;
          ended_at: string | null;
          ended_by: string | null;
          expires_at: string;
          id: string;
          owner_id: string;
          request_id: string | null;
          requester_email: string | null;
          requester_id: string;
          session_token: string;
          started_at: string;
          status: string;
        };
        Insert: {
          device_id: string;
          device_name?: string | null;
          ended_at?: string | null;
          ended_by?: string | null;
          expires_at?: string;
          id?: string;
          owner_id: string;
          request_id?: string | null;
          requester_email?: string | null;
          requester_id: string;
          session_token?: string;
          started_at?: string;
          status?: string;
        };
        Update: {
          device_id?: string;
          device_name?: string | null;
          ended_at?: string | null;
          ended_by?: string | null;
          expires_at?: string;
          id?: string;
          owner_id?: string;
          request_id?: string | null;
          requester_email?: string | null;
          requester_id?: string;
          session_token?: string;
          started_at?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sessions_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "devices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sessions_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "session_requests";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      cancel_request: { Args: { p_request_id: string }; Returns: undefined };
      device_heartbeat: { Args: { p_device_id: string }; Returns: undefined };
      end_session: { Args: { p_session_id: string }; Returns: undefined };
      expire_stale: { Args: never; Returns: undefined };
      log_activity: {
        Args: { p_action: string; p_details: Json; p_user: string };
        Returns: undefined;
      };
      request_connection: {
        Args: { p_device_code: string };
        Returns: {
          connection_code: string;
          created_at: string;
          device_id: string;
          device_name: string | null;
          expires_at: string;
          id: string;
          owner_id: string;
          requester_email: string | null;
          requester_id: string;
          responded_at: string | null;
          session_id: string | null;
          status: string;
        };
        SetofOptions: {
          from: "*";
          to: "session_requests";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      respond_request: {
        Args: { p_accept: boolean; p_request_id: string };
        Returns: {
          connection_code: string;
          created_at: string;
          device_id: string;
          device_name: string | null;
          expires_at: string;
          id: string;
          owner_id: string;
          requester_email: string | null;
          requester_id: string;
          responded_at: string | null;
          session_id: string | null;
          status: string;
        };
        SetofOptions: {
          from: "*";
          to: "session_requests";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      revoke_device: { Args: { p_device_id: string }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
