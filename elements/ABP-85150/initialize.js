function(instance, context) {
  instance.data.getRowRequestId = 0;
  instance.data.getRowChannel = null;
  instance.data.getRowChannelKey = "";

  instance.publishState("is_loading", false);
  instance.publishState("success", false);
  instance.publishState("error_message", "");

  instance.publishState("rows_json", "[]");
  instance.publishState("rows_json_list", []);
  instance.publishState("count", 0);

  instance.publishState("grouped_by_1", []);
  instance.publishState("grouped_by_2", []);
  instance.publishState("grouped_by_3", []);

  instance.publishState("result_sum_column_1", 0);
  instance.publishState("result_sum_column_2", 0);
  instance.publishState("result_sum_column_3", 0);

  instance.publishState("result_media", 0);
  instance.publishState("result_maximo", 0);
  instance.publishState("result_minimo", 0);
}