function(instance, properties, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  var supabase =
    window.SUPABUBBLE_CONNECT.supabase ||
    window.APP.supabase;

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

  function failWith(code) {
    publishError(code);
    triggerPluginEvent("auth_error");
  }

  if (!supabase || !supabase.auth) {
    failWith("supabase_client_not_ready");
    alert("Supabase não foi inicializado.");
    return;
  }

  function currentUrlWithoutHash() {
    return window.location.origin + window.location.pathname + window.location.search;
  }

  var redirectTo = properties.redirect_url || currentUrlWithoutHash();

  try {
    redirectTo = new URL(redirectTo, window.location.origin).href;
  } catch(e) {
    failWith("invalid_redirect_url");
    return;
  }

  publishError("");

  return supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectTo
    }
  }).then(function(result) {
    if (result && result.error) {
      failWith(result.error.message || "google_oauth_failed");
    }
  }).catch(function(error) {
    failWith(error && error.message ? error.message : "google_oauth_failed");
  });
}
