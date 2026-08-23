function(instance, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};

  const DEFAULT_PROFILE_IMAGE_URL =
    "https://9a110ffb3215b92bf952624b5c975e2f.cdn.bubble.io/f1778532769206x387457561949613000/219eaea67aafa864db091919ce3f5d82.jpg";

  instance.data.authSignature = "";
  instance.data.sessionCheckRunning = false;
  instance.data.sessionCheckPending = false;

  instance.publishState("script_loaded", false);
  instance.publishState("script_status", "idle");

  instance.publishState("is_logged_in", false);
  instance.publishState("auth_status", "idle");

  instance.publishState("access_token", "");
  instance.publishState("user_id", "");
  instance.publishState("email", "");
  instance.publishState("telefone", "");
  instance.publishState("nome", "Sem Nome");
  instance.publishState("profile_image_url", DEFAULT_PROFILE_IMAGE_URL);

  instance.publishState("error_message", "");
  instance.publishState("user_metadata", "{}");
  instance.publishState("provider", "");
}
