function(properties, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  var supabase =
    window.SUPABUBBLE_CONNECT.supabase ||
    window.APP.supabase;

  if (!supabase || !supabase.auth) {
    alert("Supabase não foi inicializado.");
    return;
  }

  var email = properties.email || "";
  var password = properties.password || "";

  if (!email || !password) {
    alert("Informe e-mail e senha.");
    return;
  }

  return supabase.auth.signInWithPassword({
    email: email,
    password: password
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

      await supabase.auth.signOut();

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
  .catch(function(error) {
    console.error("[SupaBubble Connect] Erro interno ao realizar login.", error);
    alert("Erro interno ao realizar login.");
  });
}
