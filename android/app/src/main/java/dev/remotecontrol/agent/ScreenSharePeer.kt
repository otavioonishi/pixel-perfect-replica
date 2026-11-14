package dev.remotecontrol.agent

import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjection
import android.util.Log
import org.json.JSONObject
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.ScreenCapturerAndroid
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceTextureHelper
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import java.nio.ByteBuffer

/**
 * Captures the screen with MediaProjection and publishes it as a WebRTC video
 * track. The agent is the offerer and owns the `control` data channel, which is
 * where the browser sends taps, swipes, keys and text.
 */
class ScreenSharePeer(
    private val context: Context,
    private val listener: Listener,
) {
    interface Listener {
        fun onLocalSdp(sdp: String)
        fun onIce(candidate: JSONObject)
        fun onConnected()
        fun onDisconnected(reason: String)
        fun onCaptureStopped()
        fun onControl(raw: String)
        fun onError(message: String)
    }

    private var eglBase: EglBase? = null
    private var factory: PeerConnectionFactory? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    private var capturer: ScreenCapturerAndroid? = null
    private var videoSource: VideoSource? = null
    private var videoTrack: VideoTrack? = null
    private var pc: PeerConnection? = null
    private var control: DataChannel? = null
    private val pendingRemoteCandidates = ArrayList<IceCandidate>()

    @Volatile
    private var closed = false

    @Volatile
    private var connected = false

    /**
     * Bumped every time the peer connection is replaced. Callbacks from an old
     * connection compare against it so a stale FAILED/ICE event cannot tear down
     * the connection that replaced it.
     */
    @Volatile
    private var generation = 0

    fun isConnected(): Boolean = connected

    fun hasCapture(): Boolean = videoTrack != null

    @Synchronized
    fun start(permissionData: Intent, width: Int, height: Int, fps: Int) {
        if (factory != null) return
        closed = false
        ensureInitialized(context)

        val egl = EglBase.create()
        eglBase = egl

        val encoder = DefaultVideoEncoderFactory(egl.eglBaseContext, true, true)
        val decoder = DefaultVideoDecoderFactory(egl.eglBaseContext)
        val created = PeerConnectionFactory.builder()
            .setVideoEncoderFactory(encoder)
            .setVideoDecoderFactory(decoder)
            .createPeerConnectionFactory()
        factory = created

        val helper = SurfaceTextureHelper.create("ScreenCapture", egl.eglBaseContext)
            ?: throw IllegalStateException("SurfaceTextureHelper indisponível")
        surfaceTextureHelper = helper

        val source = created.createVideoSource(true)
        videoSource = source
        val track = created.createVideoTrack("screen", source)
        videoTrack = track

        val screenCapturer = ScreenCapturerAndroid(
            permissionData,
            object : MediaProjection.Callback() {
                override fun onStop() {
                    if (closed) return
                    listener.onCaptureStopped()
                }
            },
        )
        capturer = screenCapturer
        screenCapturer.initialize(helper, context, source.capturerObserver)
        screenCapturer.startCapture(width, height, fps)
    }

    /**
     * Creates the PeerConnection on demand (or renegotiates when it is idle) and
     * sends an offer. Called when a viewer announces itself with `ready`.
     */
    @Synchronized
    fun negotiate() {
        if (closed) return
        val track = videoTrack ?: return
        val existing = pc
        if (existing != null) {
            if (existing.connectionState() == PeerConnection.PeerConnectionState.CONNECTED) return
            if (existing.signalingState() == PeerConnection.SignalingState.STABLE) {
                createOffer(existing)
            }
            return
        }

        val created = factory ?: return
        val config = PeerConnection.RTCConfiguration(iceServers()).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            bundlePolicy = PeerConnection.BundlePolicy.MAXBUNDLE
            rtcpMuxPolicy = PeerConnection.RtcpMuxPolicy.REQUIRE
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
        }
        val connection = created.createPeerConnection(config, observer(++generation)) ?: run {
            listener.onError("Não foi possível criar a PeerConnection")
            return
        }
        pc = connection
        connection.addTrack(track, listOf("screen"))

        val channel = connection.createDataChannel(
            "control",
            DataChannel.Init().apply { ordered = true },
        )
        control = channel
        channel?.registerObserver(dataObserver(generation))
        createOffer(connection)
    }

    /** Drops the current peer connection but keeps capturing the screen. */
    @Synchronized
    fun reset() {
        generation += 1
        connected = false
        pendingRemoteCandidates.clear()
        val channel = control
        control = null
        if (channel != null) {
            try {
                channel.unregisterObserver()
            } catch (_: Exception) {
                // already gone
            }
            try {
                channel.close()
            } catch (_: Exception) {
                // already gone
            }
            try {
                channel.dispose()
            } catch (_: Exception) {
                // already gone
            }
        }
        val connection = pc
        pc = null
        if (connection != null) {
            try {
                connection.close()
            } catch (_: Exception) {
                // already gone
            }
            try {
                connection.dispose()
            } catch (_: Exception) {
                // already gone
            }
        }
    }

    @Synchronized
    fun stop() {
        closed = true
        reset()

        val screenCapturer = capturer
        capturer = null
        if (screenCapturer != null) {
            try {
                screenCapturer.stopCapture()
            } catch (_: Exception) {
                // capture may not have started
            }
            try {
                screenCapturer.dispose()
            } catch (_: Exception) {
                // already gone
            }
        }

        videoTrack?.dispose()
        videoTrack = null
        videoSource?.dispose()
        videoSource = null
        surfaceTextureHelper?.dispose()
        surfaceTextureHelper = null
        factory?.dispose()
        factory = null
        eglBase?.release()
        eglBase = null
    }

    @Synchronized
    fun handleAnswer(sdp: String) {
        val connection = pc ?: return
        connection.setRemoteDescription(
            object : SdpObserver {
                override fun onCreateSuccess(sdp: SessionDescription?) = Unit
                override fun onSetSuccess() = flushRemoteCandidates(connection)
                override fun onCreateFailure(error: String?) = Unit
                override fun onSetFailure(error: String?) {
                    listener.onError(error ?: "Falha ao aplicar a resposta")
                }
            },
            SessionDescription(SessionDescription.Type.ANSWER, sdp),
        )
    }

    @Synchronized
    fun handleIce(candidate: JSONObject) {
        val connection = pc ?: return
        val sdp = candidate.optString("candidate")
        if (sdp.isEmpty()) return
        val ice = IceCandidate(
            candidate.optString("sdpMid"),
            candidate.optInt("sdpMLineIndex", 0),
            sdp,
        )
        // ICE can arrive before the answer, and addIceCandidate throws while the
        // remote description is missing, so hold them until it is applied.
        if (connection.remoteDescription == null) {
            pendingRemoteCandidates.add(ice)
            return
        }
        addCandidate(connection, ice)
    }

    @Synchronized
    private fun flushRemoteCandidates(connection: PeerConnection) {
        val pending = ArrayList(pendingRemoteCandidates)
        pendingRemoteCandidates.clear()
        for (ice in pending) addCandidate(connection, ice)
    }

    private fun addCandidate(connection: PeerConnection, ice: IceCandidate) {
        try {
            connection.addIceCandidate(ice)
        } catch (error: Exception) {
            Log.w(TAG, "addIceCandidate", error)
        }
    }

    fun sendControl(raw: String): Boolean {
        val channel = control ?: return false
        return try {
            channel.send(
                DataChannel.Buffer(ByteBuffer.wrap(raw.toByteArray(Charsets.UTF_8)), false),
            )
        } catch (error: Exception) {
            Log.w(TAG, "sendControl", error)
            false
        }
    }

    private fun createOffer(connection: PeerConnection) {
        connection.createOffer(
            object : SdpObserver {
                override fun onCreateSuccess(sdp: SessionDescription?) {
                    if (sdp == null) return
                    val offer = sdp
                    connection.setLocalDescription(
                        object : SdpObserver {
                            override fun onCreateSuccess(sdp: SessionDescription?) = Unit
                            override fun onSetSuccess() {
                                if (!closed) listener.onLocalSdp(offer.description)
                            }
                            override fun onCreateFailure(error: String?) = Unit
                            override fun onSetFailure(error: String?) {
                                listener.onError(error ?: "Falha ao definir a oferta local")
                            }
                        },
                        offer,
                    )
                }

                override fun onSetSuccess() = Unit
                override fun onCreateFailure(error: String?) {
                    listener.onError(error ?: "Falha ao criar a oferta")
                }
                override fun onSetFailure(error: String?) = Unit
            },
            MediaConstraints(),
        )
    }

    private fun iceServers(): List<PeerConnection.IceServer> {
        val servers = ArrayList<PeerConnection.IceServer>()
        servers.add(
            PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
        )
        servers.add(
            PeerConnection.IceServer.builder("stun:global.stun.twilio.com:3478").createIceServer(),
        )
        if (BuildConfig.TURN_URL.isNotEmpty()) {
            val builder = PeerConnection.IceServer.builder(BuildConfig.TURN_URL)
            if (BuildConfig.TURN_USERNAME.isNotEmpty()) {
                builder.setUsername(BuildConfig.TURN_USERNAME)
            }
            if (BuildConfig.TURN_CREDENTIAL.isNotEmpty()) {
                builder.setPassword(BuildConfig.TURN_CREDENTIAL)
            }
            servers.add(builder.createIceServer())
        }
        return servers
    }

    private fun observer(gen: Int) = object : PeerConnection.Observer {
        override fun onSignalingChange(newState: PeerConnection.SignalingState?) = Unit

        override fun onIceConnectionChange(newState: PeerConnection.IceConnectionState?) {
            if (gen != generation) return
            if (newState == PeerConnection.IceConnectionState.FAILED) {
                connected = false
                listener.onDisconnected("A conexão ICE falhou")
            }
        }

        override fun onIceConnectionReceivingChange(receiving: Boolean) = Unit

        override fun onIceGatheringChange(newState: PeerConnection.IceGatheringState?) = Unit

        override fun onIceCandidate(candidate: IceCandidate?) {
            if (candidate == null || gen != generation || closed) return
            val json = JSONObject()
                .put("candidate", candidate.sdp)
                .put("sdpMid", candidate.sdpMid ?: "")
                .put("sdpMLineIndex", candidate.sdpMLineIndex)
            listener.onIce(json)
        }

        override fun onIceCandidatesRemoved(candidates: Array<IceCandidate>?) = Unit

        override fun onAddStream(stream: MediaStream?) = Unit

        override fun onRemoveStream(stream: MediaStream?) = Unit

        override fun onDataChannel(channel: DataChannel?) = Unit

        override fun onRenegotiationNeeded() = Unit

        override fun onConnectionChange(newState: PeerConnection.PeerConnectionState?) {
            if (gen != generation) return
            when (newState) {
                PeerConnection.PeerConnectionState.CONNECTED -> {
                    connected = true
                    listener.onConnected()
                }

                PeerConnection.PeerConnectionState.DISCONNECTED -> {
                    connected = false
                }

                PeerConnection.PeerConnectionState.FAILED -> {
                    connected = false
                    listener.onDisconnected("A conexão WebRTC falhou")
                }

                else -> Unit
            }
        }
    }

    private fun dataObserver(gen: Int) = object : DataChannel.Observer {
        override fun onBufferedAmountChange(previousAmount: Long) = Unit

        override fun onStateChange() = Unit

        override fun onMessage(buffer: DataChannel.Buffer?) {
            if (gen != generation) return
            val data = buffer?.data ?: return
            val bytes = ByteArray(data.remaining())
            data.get(bytes)
            listener.onControl(String(bytes, Charsets.UTF_8))
        }
    }

    companion object {
        private const val TAG = "ScreenSharePeer"

        @Volatile
        private var initialized = false

        fun ensureInitialized(context: Context) {
            if (initialized) return
            synchronized(this) {
                if (initialized) return
                PeerConnectionFactory.initialize(
                    PeerConnectionFactory.InitializationOptions
                        .builder(context.applicationContext)
                        .setEnableInternalTracer(false)
                        .createInitializationOptions(),
                )
                initialized = true
            }
        }
    }
}
