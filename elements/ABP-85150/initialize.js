function(instance, context) {
  instance.publishState("success", false);
  instance.publishState("rows_json", "[]");
  instance.publishState("rows_json_list", []);
  instance.publishState("count", 0);
  instance.publishState("error_message", "");
  instance.publishState("is_loading", false);
}
