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
  instance.publishState("profile_image_url", "https://9a110ffb3215b92bf952624b5c975e2f.cdn.bubble.io/f1778532769206x387457561949613000/219eaea67aafa864db091919ce3f5d82.jpg");  
}
