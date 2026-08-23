function(instance, context) {
  instance.data.getRowRequestId = 0;
  instance.data.getRowChannel = null;
  instance.data.getRowChannelKey = "";
  instance.data.getRowInstanceKey = "";

  instance.publishState("is_loading", false);
  instance.publishState("success", false);
  instance.publishState("error_message", "");
  instance.publishState("debug_info", "{}");

  instance.publishState("rows_json", "[]");
  instance.publishState("rows_json_list", []);
  instance.publishState("count", 0);
  instance.publishState("total_count", 0);
  instance.publishState("current_page", 1);
  instance.publishState("total_pages", 0);
  instance.publishState("has_more", false);

  instance.publishState("grouped_by_1", []);
  instance.publishState("grouped_by_2", []);
  instance.publishState("grouped_by_3", []);
  instance.publishState("grouped_by_1_count", []);
  instance.publishState("grouped_by_2_count", []);
  instance.publishState("grouped_by_3_count", []);
  instance.publishState("grouped_by_1_aggregate", []);
  instance.publishState("grouped_by_2_aggregate", []);
  instance.publishState("grouped_by_3_aggregate", []);
  instance.publishState("grouped_by_1_json", "[]");
  instance.publishState("grouped_by_2_json", "[]");
  instance.publishState("grouped_by_3_json", "[]");

  instance.publishState("distinct_values", []);
  instance.publishState("distinct_count", 0);

  instance.publishState("balance_positive_sum", 0);
  instance.publishState("balance_negative_sum", 0);
  instance.publishState("balance_result", 0);
  instance.publishState("balance_total_rows", 0);

  instance.publishState("result_sum_column_1", 0);
  instance.publishState("result_sum_column_2", 0);
  instance.publishState("result_sum_column_3", 0);
  instance.publishState("result_media", 0);
  instance.publishState("result_maximo", 0);
  instance.publishState("result_minimo", 0);
}