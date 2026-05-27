function(instance, properties, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  var supabase =
    window.SUPABUBBLE_CONNECT.supabase ||
    window.APP.supabase;

  var DEFAULT_PROFILE_IMAGE_URL =
    "https://9a110ffb3215b92bf952624b5c975e2f.cdn.bubble.io/f1778532769206x387457561949613000/219eaea67aafa864db091919ce3f5d82.jpg";

  function publishError(message) {
    try {
      instance.publishState("error_message", message || "");
    } catch(e) {}
  }

  function triggerPluginEvent(eventName) {
    try {
      if (typeof instance.triggerEvent === "function") {
        instance.triggerEvent(eventName);
      }
    } catch(e) {}
  }

  function publishLoggedOut() {
    instance.publishState("is_logged_in", false);
    instance.publishState("auth_status", "logged_out");
    instance.publishState("access_token", "");
    instance.publishState("user_id", "");
    instance.publishState("email", "");
    instance.publishState("telefone", "");
    instance.publishState("nome", "Sem Nome");
    instance.publishState("profile_image_url", DEFAULT_PROFILE_IMAGE_URL);
    instance.publishState("user_metadata", "{}");
    instance.publishState("provider", "");
  }

  if (!supabase || !supabase.auth) {
    publishError("supabase_client_not_ready");
    triggerPluginEvent("auth_error");
    return;
  }

  var shouldRedirect =
    properties.redirect_after_logout === true ||
    properties.checkbox === true;

  var redirectUrl =
    properties.redirect_url ||
    properties.input ||
    "";

  return supabase.auth.signOut().then(function(result) {
    if (result && result.error) {
      publishError(result.error.message || "logout_failed");
      triggerPluginEvent("auth_error");
      return;
    }

    publishError("");
    publishLoggedOut();

    triggerPluginEvent("user_logged_out");
    triggerPluginEvent("auth_ready");

    if (shouldRedirect === true && redirectUrl) {
      window.location.href = redirectUrl;
    }
  }).catch(function(error) {
    publishError(error && error.message ? error.message : "logout_failed");
    triggerPluginEvent("auth_error");
  });
}