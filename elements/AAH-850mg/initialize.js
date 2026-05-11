function(instance, context) {
  window.APP = window.APP || {};

  instance.publishState("script_loaded", false);
  instance.publishState("script_status", "idle");

  instance.publishState("is_logged_in", false);
  instance.publishState("auth_status", "checking");

  instance.publishState("access_token", "");
  instance.publishState("refresh_token", "");
  instance.publishState("user_id", "");
  instance.publishState("email", "");
  instance.publishState("telefone", "");
  instance.publishState("nome", "Sem Nome");
}
