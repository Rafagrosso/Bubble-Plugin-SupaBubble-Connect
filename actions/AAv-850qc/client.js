function(properties, context) {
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
  }

  if (profileImageUrl) {
    userData.picture = profileImageUrl;
    userData.avatar_url = profileImageUrl;
    userData.profile_image_url = profileImageUrl;
  }

  if (Object.keys(userData).length === 0) {
    return;
  }

  var updateMetadata = function() {
    return window.APP.supabase.auth.updateUser({
      data: userData
    }).then(function(result) {
      if (result.error) {
        alert("Erro ao atualizar dados do usuário: " + result.error.message);
      }
    });
  };

  if (!phone) {
    return updateMetadata();
  }

  return window.APP.supabase.auth.updateUser({
    phone: phone
  }).then(function() {
    return updateMetadata();
  }).catch(function() {
    return updateMetadata();
  });
}