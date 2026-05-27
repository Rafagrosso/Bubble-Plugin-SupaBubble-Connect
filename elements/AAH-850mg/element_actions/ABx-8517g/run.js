function(instance, properties, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  var supabase =
    window.SUPABUBBLE_CONNECT.supabase ||
    window.APP.supabase;

  if (!supabase || !supabase.auth) {
    alert("Supabase não foi inicializado.");
    return;
  }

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

  var email = properties.email || "";
  var password = properties.password || "";

  if (!email || !password) {
    publishError("missing_email_or_password");
    alert("Informe e-mail e senha.");
    return;
  }

  return supabase.auth.signInWithPassword({
    email: email,
    password: password
  }).then(function(result) {
    if (result.error) {
      publishError(result.error.message || "invalid_login");
      alert("E-mail ou senha inválidos.");
      triggerPluginEvent("auth_error");
      return;
    }

    var user = result.data && result.data.user ? result.data.user : null;

    if (!user) {
      publishError("login_user_not_found");
      alert("Não foi possível realizar o login.");
      triggerPluginEvent("auth_error");
      return;
    }

    var exigirEmailConfirmado =
      properties.require_confirmed_email === true;

    var emailConfirmado =
      !!user.email_confirmed_at ||
      !!user.confirmed_at;

    if (exigirEmailConfirmado && !emailConfirmado) {
      return supabase.auth.signOut().then(function() {
        publishError("email_not_confirmed");
        alert("Confirme seu e-mail antes de acessar sua conta.");
        triggerPluginEvent("auth_error");
      });
    }

    publishError("");

    if (
      properties.redirect_after_login === true &&
      properties.redirect_url
    ) {
      window.location.href = properties.redirect_url;
    }

  }).catch(function(error) {
    publishError(error && error.message ? error.message : "login_failed");
    alert("Erro interno ao realizar login.");
    triggerPluginEvent("auth_error");
  });
}