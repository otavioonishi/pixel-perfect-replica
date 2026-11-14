# WebRTC keeps most of its work in native code; the Java surface is accessed
# through JNI, so keep the org.webrtc classes intact.
-keep class org.webrtc.** { *; }
-dontwarn org.webrtc.**

# OkHttp ships optional platform integrations that are not used on Android.
-dontwarn okhttp3.**
-dontwarn okio.**
