function(properties, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  var supabase =
    window.SUPABUBBLE_CONNECT.supabase ||
    window.APP.supabase;

  if (!supabase) {
    alert("Supabase não foi inicializado.");
    return;
  }

  var name = properties.name;
  var phone = properties.phone;
  var profileImageUrl = properties.profile_image_url;

  var userData = {};

  function normalizeUrl(url) {
    if (!url) return "";

    url = String(url).trim();

    if (url.indexOf("//") === 0) {
      return "https:" + url;
    }

    return url;
  }

  profileImageUrl = normalizeUrl(profileImageUrl);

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
      alert("Erro ao atualizar dados do usuário: " + result.error.message);
      return;
    }

    console.log("Dados do usuário atualizados com sucesso.");
  }).catch(function(error) {
    alert("Erro inesperado ao atualizar dados do usuário.");
    console.error(error);
  });
}