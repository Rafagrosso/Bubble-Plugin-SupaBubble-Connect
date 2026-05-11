function(properties, context) {
  var name = properties.name;
  var phone = properties.phone;

  var userData = {};

  if (name) {
    userData.name = name;
    userData.full_name = name;
    userData.display_name = name;
  }

  if (phone) {
    userData.phone = phone;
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
  }).then(function(phoneResult) {
    if (phoneResult.error) {
      return updateMetadata();
    }

    return updateMetadata();
  }).catch(function() {
    return updateMetadata();
  });
}
