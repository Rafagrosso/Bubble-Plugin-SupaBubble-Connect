function(properties, context) {
  window.APP.supabase.auth.signOut()
    .then(function () {
      var shouldRedirect = properties.checkbox;
      var redirectUrl = properties.input;

      if (shouldRedirect === true && redirectUrl) {
        window.location.href = redirectUrl;
      }
    });
}
