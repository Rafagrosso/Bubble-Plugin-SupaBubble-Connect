function(properties, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  var supabase =
    window.SUPABUBBLE_CONNECT.supabase ||
    window.APP.supabase;

  if (!supabase || !supabase.auth) {
    console.error("[SupaBubble Connect] Supabase não foi inicializado.");
    return;
  }

  var shouldRedirect = properties.checkbox === true;
  var redirectUrl = properties.input;

  return supabase.auth.signOut()
    .then(function(result) {
      if (result && result.error) {
        console.error("[SupaBubble Connect] Erro ao sair da conta: " + result.error.message);
        return;
      }

      if (shouldRedirect && redirectUrl) {
        window.location.href = redirectUrl;
      }
    })
    .catch(function(error) {
      console.error("[SupaBubble Connect] Erro inesperado ao sair da conta.", error);
    });
}
