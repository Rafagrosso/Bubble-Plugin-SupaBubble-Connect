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

  function failWith(code, message) {
    publishError(code);
    triggerPluginEvent("auth_error");
    if (message) alert(message);
  }

  if (!supabase || !supabase.auth) {
    failWith("supabase_client_not_ready", "Supabase não foi inicializado.");
    return;
  }

  var email = properties.email || "";
  var password = properties.password || "";
  var name = properties.name || "";
  var phone = properties.phone || "";

  if (!email) {
    failWith("missing_email", "Informe o e-mail.");
    return;
  }

  if (!password) {
    failWith("missing_password", "Informe a senha.");
    return;
  }

  if (String(password).length < 6) {
    failWith("password_too_short", "A senha deve ter no mínimo 6 caracteres.");
    return;
  }

  var metadata = {};

  if (name) {
    metadata.name = name;
    metadata.full_name = name;
    metadata.display_name = name;
  }

  if (phone) {
    metadata.phone = phone;
  }

  return supabase.auth.signUp({
    email: email,
    password: password,
    options: {
      data: metadata
    }
  }).then(function(result) {
    if (result.error) {
      failWith(
        result.error.message || "signup_failed",
        "Erro ao cadastrar usuário: " + result.error.message
      );
      return;
    }

    publishError("");

    return supabase.auth.signOut().then(function(logoutResult) {
      if (logoutResult && logoutResult.error) {
        failWith(
          logoutResult.error.message || "signup_signout_failed",
          "Usuário cadastrado, mas ocorreu erro ao sair da conta: " + logoutResult.error.message
        );
        return;
      }

      if (properties.redirect_after_signup === true && properties.redirect_url) {
        window.location.href = properties.redirect_url;
      }
    });
  }).catch(function(error) {
    failWith(
      error && error.message ? error.message : "signup_failed",
      "Erro inesperado ao cadastrar usuário."
    );
  });
}
