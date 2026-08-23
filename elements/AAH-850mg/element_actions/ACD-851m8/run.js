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

  function normalizeUrl(url) {
    if (!url) return "";

    url = String(url).trim();

    if (url.indexOf("//") === 0) {
      return "https:" + url;
    }

    return url;
  }

  var name = properties.name;
  var phone = properties.phone;
  var profileImageUrl = normalizeUrl(properties.profile_image_url);

  var userData = {};

  if (name) {
    userData.name = name;
    userData.full_name = name;
    userData.display_name = name;
  }

  if (phone) {
    userData.phone = phone;
    userData.telefone = phone;
    userData.phone_number = phone;
  }

  if (profileImageUrl) {
    userData.picture = profileImageUrl;
    userData.avatar_url = profileImageUrl;
    userData.profile_image_url = profileImageUrl;
    userData.photo_url = profileImageUrl;
    userData.image = profileImageUrl;
  }

  if (Object.keys(userData).length === 0) {
    return;
  }

  return supabase.auth.updateUser({
    data: userData
  }).then(function(result) {
    if (result.error) {
      failWith(
        result.error.message || "update_user_failed",
        "Erro ao atualizar dados do usuário: " + result.error.message
      );
      return;
    }

    publishError("");
  }).catch(function(error) {
    failWith(
      error && error.message ? error.message : "update_user_failed",
      "Erro inesperado ao atualizar dados do usuário."
    );
  });
}
