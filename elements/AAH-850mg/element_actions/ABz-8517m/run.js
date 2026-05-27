function(properties, context) {
  var email = properties.email;
  var password = properties.password;
  var name = properties.name;
  var phone = properties.phone;

  if (!email) {
    alert("Informe o e-mail.");
    return;
  }

  if (!password) {
    alert("Informe a senha.");
    return;
  }

  if (password.length < 6) {
    alert("A senha deve ter no mínimo 6 caracteres.");
    return;
  }

  var metadata = {};

  if (name) {
    metadata.name = name;
  }

  if (phone) {
    metadata.phone = phone;
  }

  return window.APP.supabase.auth.signUp({
    email: email,
    password: password,
    options: {
      data: metadata
    }
  }).then(function(result) {
    if (result.error) {
      alert("Erro ao cadastrar usuário: " + result.error.message);
      return;
    }

    return window.APP.supabase.auth.signOut().then(function(logoutResult) {
      if (logoutResult && logoutResult.error) {
        alert("Usuário cadastrado, mas ocorreu erro ao sair da conta: " + logoutResult.error.message);
        return;
      }

      if (properties.redirect_after_signup === true && properties.redirect_url) {
        window.location.href = properties.redirect_url;
      }
    });
  }).catch(function(error) {
    alert("Erro inesperado: " + error.message);
  });
}
