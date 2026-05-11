function(properties, context) {

  return window.APP.supabase.auth.signInWithPassword({
    email: properties.email,
    password: properties.password
  })
  .then(async function(result) {

    if (result.error) {
      alert("E-mail ou senha inválidos.");
      return;
    }

    const user = result.data && result.data.user ? result.data.user : null;

    if (!user) {
      alert("Não foi possível realizar o login.");
      return;
    }

    const exigirEmailConfirmado =
      properties.require_confirmed_email === true;

    const emailConfirmado =
      !!user.email_confirmed_at ||
      !!user.confirmed_at;

    if (exigirEmailConfirmado && !emailConfirmado) {

      await window.APP.supabase.auth.signOut();

      alert("Confirme seu e-mail antes de acessar sua conta.");

      return;
    }

    if (
      properties.redirect_after_login === true &&
      properties.redirect_url
    ) {
      window.location.href = properties.redirect_url;
    }

  })
  .catch(function() {
    alert("Erro interno ao realizar login.");
  });

}