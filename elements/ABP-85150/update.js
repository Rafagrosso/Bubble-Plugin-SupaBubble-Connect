function(instance,properties,context){
  var tableName=properties.table_name;
  var selectColumns=properties.select_columns||"*";
  var orderColumn=properties.order_column;
  var ascending=properties.ascending===true;
  var limit=properties.limit;
  var showErrorPopup=properties.show_error_popup===true;
  var enableRealtime=properties.enable_realtime===true;
  var enableGroupBy=properties.enabled_group_by===true;
  var groupByColumn1=properties.group_by_column_a||"";
  var groupByColumn2=properties.group_by_column_2||"";
  var groupByColumn3=properties.group_by_column_3||"";
  var groupAggregateColumn1=properties.group_aggregate_column_1||"";
  var groupAggregateColumn2=properties.group_aggregate_column_2||"";
  var groupAggregateColumn3=properties.group_aggregate_column_3||"";
  var enableDistinct=properties.enabled_distinct===true;
  var distinctColumn=properties.distinct_column||"";
  var enableTextSearch=properties.enabled_text_search===true;
  var searchText=properties.search_text||"";
  var searchColumns=properties.search_columns||"";
  var advancedFiltersJson=properties.advanced_filters_json||"";
  var enableBalanceSummary=properties.enabled_balance_summary===true;
  var balanceTypeColumn=properties.balance_type_column||"";
  var balanceAmountColumn=properties.balance_amount_column||"";
  var balancePositiveValue=properties.balance_positive_value||"";
  var balanceNegativeValue=properties.balance_negative_value||"";
  var balanceAllRows=properties.balance_all_rows===true;
  var balancePageSize=Number(properties.balance_page_size||1000);
  var page=Number(properties.page||1);
  var pageSize=Number(properties.page_size||0);
  var filterLogic=String(properties.filter_logic||"AND").toUpperCase();

  if(filterLogic!=="OR")filterLogic="AND";
  if(isNaN(page)||page<1)page=1;
  if(isNaN(pageSize)||pageSize<0)pageSize=0;
  if(isNaN(balancePageSize)||balancePageSize<1)balancePageSize=1000;

  var filters=[
    {column:properties.filter_column1,operator:properties.filter_operator1,value:properties.filter_value1},
    {column:properties.filter_column2,operator:properties.filter_operator2,value:properties.filter_value2},
    {column:properties.filter_column3,operator:properties.filter_operator3,value:properties.filter_value3},
    {column:properties.filter_column4,operator:properties.filter_operator4,value:properties.filter_value4}
  ];

  var debugInfo={};
  var requestId=(instance.data.getRowRequestId||0)+1;
  instance.data.getRowRequestId=requestId;

  function clearRows(){
    instance.publishState("rows_json","[]");
    instance.publishState("rows_json_list",[]);
    instance.publishState("count",0);
    instance.publishState("total_count",0);
    instance.publishState("current_page",page);
    instance.publishState("total_pages",0);
    instance.publishState("has_more",false);
    instance.publishState("grouped_by_1",[]);
    instance.publishState("grouped_by_2",[]);
    instance.publishState("grouped_by_3",[]);
    instance.publishState("grouped_by_1_count",[]);
    instance.publishState("grouped_by_2_count",[]);
    instance.publishState("grouped_by_3_count",[]);
    instance.publishState("grouped_by_1_aggregate",[]);
    instance.publishState("grouped_by_2_aggregate",[]);
    instance.publishState("grouped_by_3_aggregate",[]);
    instance.publishState("grouped_by_1_json","[]");
    instance.publishState("grouped_by_2_json","[]");
    instance.publishState("grouped_by_3_json","[]");
    instance.publishState("distinct_values",[]);
    instance.publishState("distinct_count",0);
    instance.publishState("balance_positive_sum",0);
    instance.publishState("balance_negative_sum",0);
    instance.publishState("balance_result",0);
    instance.publishState("balance_total_rows",0);
    instance.publishState("result_sum_column_1",0);
    instance.publishState("result_sum_column_2",0);
    instance.publishState("result_sum_column_3",0);
    instance.publishState("result_media",0);
    instance.publishState("result_maximo",0);
    instance.publishState("result_minimo",0);
  }

  function publishDebug(extra){
    var data={};
    Object.keys(debugInfo).forEach(function(key){data[key]=debugInfo[key];});
    if(extra)Object.keys(extra).forEach(function(key){data[key]=extra[key];});
    instance.publishState("debug_info",JSON.stringify(data));
  }

  function setError(message,allowPopup){
    if(instance.data.getRowRequestId!==requestId)return;
    instance.publishState("success",false);
    clearRows();
    instance.publishState("error_message",message);
    instance.publishState("is_loading",false);
    publishDebug({success:false,error:message});
    if(showErrorPopup&&allowPopup===true)alert(message);
  }

  function waitForSupabase(callback,attemptsLeft){
    if(window.APP&&window.APP.supabase){callback(window.APP.supabase);return;}
    if(attemptsLeft<=0){setError("Supabase não foi inicializado.",true);return;}
    setTimeout(function(){waitForSupabase(callback,attemptsLeft-1);},300);
  }

  function removeRealtimeChannel(supabase){
    if(instance.data.getRowChannel){
      supabase.removeChannel(instance.data.getRowChannel);
      instance.data.getRowChannel=null;
      instance.data.getRowChannelKey="";
    }
  }

  function normalizeText(value){
    return String(value||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
  }

  function normalizeOperator(operator){
    var op=normalizeText(operator);
    if(op==="eq"||op==="igual")return"eq";
    if(op==="neq"||op==="diferente")return"neq";
    if(op==="gt"||op==="maior que")return"gt";
    if(op==="gte"||op==="maior ou igual")return"gte";
    if(op==="lt"||op==="menor que")return"lt";
    if(op==="lte"||op==="menor ou igual")return"lte";
    if(op==="like"||op==="parecido")return"like";
    if(op==="ilike"||op==="parecido sem diferenciar maiusculas/minusculas"||op==="parecido sem diferenciar maiusculas minusculas")return"ilike";
    if(op==="in"||op==="dentro de uma lista")return"in";
    if(op==="is"||op==="e null / true / false")return"is";
    if(op==="entre"||op==="between")return"between";
    if(op==="apos da data"||op==="apos a data"||op==="depois da data")return"date_after";
    if(op==="antes da data")return"date_before";
    return"eq";
  }

  function parseNumberValue(value){
    if(value===null||value===undefined||value==="")return 0;
    if(typeof value==="number")return isNaN(value)?0:value;
    var text=String(value).trim();
    if(text==="")return 0;
    text=text.replace(/R\$/g,"").replace(/\s/g,"").trim();
    var hasComma=text.indexOf(",")!==-1;
    var hasDot=text.indexOf(".")!==-1;
    if(hasComma&&hasDot)text=text.replace(/\./g,"").replace(",",".");
    else if(hasComma)text=text.replace(",",".");
    text=text.replace(/[^0-9.-]/g,"");
    var numberValue=Number(text);
    return isNaN(numberValue)?0:numberValue;
  }

  function parseValue(value){
    if(value===null||value===undefined)return"";
    var text=String(value).trim();
    if(text==="")return"";
    if(normalizeText(text)==="null")return null;
    if(normalizeText(text)==="true")return true;
    if(normalizeText(text)==="false")return false;
    var numberValue=parseNumberValue(text);
    if(!isNaN(numberValue)&&text.match(/^-?\d+(?:[\.,]\d+)?$/))return numberValue;
    return text;
  }

  function parseList(value){
    if(value===null||value===undefined||String(value).trim()==="")return[];
    return String(value).split(",").map(function(item){return parseValue(item);}).filter(function(item){return item!=="";});
  }

  function parseRange(value){
    if(value===null||value===undefined)return null;
    var parts=String(value).split(/\s+e\s+|\s+ate\s+|\s+até\s+|\|/i).map(function(item){return item.trim();}).filter(function(item){return item!=="";});
    if(parts.length<2)return null;
    return{start:parseValue(parts[0]),end:parseValue(parts[1])};
  }

  function formatOrValue(value){
    if(value===null)return"null";
    if(value===true)return"true";
    if(value===false)return"false";
    return String(value).replace(/,/g,"\\,").trim();
  }

  function getAdvancedFilters(){
    if(!advancedFiltersJson||String(advancedFiltersJson).trim()==="")return[];
    try{
      var parsed=JSON.parse(advancedFiltersJson);
      if(!Array.isArray(parsed))return[];
      return parsed.map(function(item){return{column:item.column,operator:item.operator,value:item.value};});
    }catch(error){
      debugInfo.advanced_filters_error=error.message;
      return[];
    }
  }

  function getAllFilters(){
    return filters.concat(getAdvancedFilters());
  }

  function buildOrCondition(filter){
    var column=filter.column;
    var operator=normalizeOperator(filter.operator);
    var rawValue=filter.value;
    if(!column)return"";
    if(operator!=="is"&&(rawValue===null||rawValue===undefined||String(rawValue).trim()===""))return"";
    if(operator==="between"){
      var range=parseRange(rawValue);
      if(!range)return"";
      return"and("+column+".gte."+formatOrValue(range.start)+","+column+".lte."+formatOrValue(range.end)+")";
    }
    if(operator==="date_after")return column+".gt."+formatOrValue(String(rawValue).trim());
    if(operator==="date_before")return column+".lt."+formatOrValue(String(rawValue).trim());
    if(operator==="in"){
      var list=parseList(rawValue);
      if(list.length===0)return"";
      return column+".in.("+list.map(formatOrValue).join(",")+")";
    }
    return column+"."+operator+"."+formatOrValue(parseValue(rawValue));
  }

  function applyFilters(query,logic){
    var allFilters=getAllFilters();
    if(logic==="OR"){
      var orConditions=allFilters.map(function(filter){return buildOrCondition(filter);}).filter(function(condition){return condition!=="";});
      if(orConditions.length>0)query=query.or(orConditions.join(","));
      return query;
    }
    allFilters.forEach(function(filter){
      var column=filter.column;
      var operator=normalizeOperator(filter.operator);
      var rawValue=filter.value;
      if(!column)return;
      if(operator!=="is"&&(rawValue===null||rawValue===undefined||String(rawValue).trim()===""))return;
      if(operator==="eq")query=query.eq(column,parseValue(rawValue));
      else if(operator==="neq")query=query.neq(column,parseValue(rawValue));
      else if(operator==="gt")query=query.gt(column,parseValue(rawValue));
      else if(operator==="gte")query=query.gte(column,parseValue(rawValue));
      else if(operator==="lt")query=query.lt(column,parseValue(rawValue));
      else if(operator==="lte")query=query.lte(column,parseValue(rawValue));
      else if(operator==="like")query=query.like(column,String(rawValue));
      else if(operator==="ilike")query=query.ilike(column,String(rawValue));
      else if(operator==="in"){
        var list=parseList(rawValue);
        if(list.length>0)query=query.in(column,list);
      }else if(operator==="is")query=query.is(column,parseValue(rawValue));
      else if(operator==="between"){
        var range=parseRange(rawValue);
        if(range)query=query.gte(column,range.start).lte(column,range.end);
      }else if(operator==="date_after")query=query.gt(column,String(rawValue).trim());
      else if(operator==="date_before")query=query.lt(column,String(rawValue).trim());
    });
    return query;
  }

  function applyTextSearch(query){
    var text=String(searchText||"").trim();
    if(!enableTextSearch||text===""||!searchColumns)return query;
    var columns=String(searchColumns).split(",").map(function(item){return item.trim();}).filter(function(item){return item!=="";});
    if(columns.length===0)return query;
    var escaped=text.replace(/,/g,"\\,");
    query=query.or(columns.map(function(column){return column+".ilike.%"+escaped+"%";}).join(","));
    return query;
  }

  function getNumberValue(row,columnName){
    if(!row||!columnName)return 0;
    return parseNumberValue(row[columnName]);
  }

  function calculateExpression(row,expression){
    if(!expression)return 0;
    expression=String(expression).trim();
    if(!expression)return 0;
    if(expression.indexOf('"')===-1&&expression.indexOf("+")===-1&&expression.indexOf("-")===-1&&expression.indexOf("*")===-1&&expression.indexOf("/")===-1&&expression.indexOf("(")===-1&&expression.indexOf(")")===-1)return getNumberValue(row,expression);
    var tokens=expression.match(/"[^"]+"|\d+(?:[\.,]\d+)?|\+|\-|\*|\/|\(|\)/g);
    if(!tokens||tokens.length===0)return 0;
    var index=0;
    function currentToken(){return tokens[index];}
    function consumeToken(){var token=tokens[index];index+=1;return token;}
    function tokenToValue(token){
      if(!token)return 0;
      if(token.charAt(0)==='"'&&token.charAt(token.length-1)==='"')return getNumberValue(row,token.replace(/^"/,"").replace(/"$/,""));
      return parseNumberValue(token);
    }
    function parseFactor(){
      var token=currentToken();
      if(token==="+"){consumeToken();return parseFactor();}
      if(token==="-"){consumeToken();return-parseFactor();}
      if(token==="("){
        consumeToken();
        var value=parseExpressionLevel();
        if(currentToken()===")")consumeToken();
        return value;
      }
      return tokenToValue(consumeToken());
    }
    function parseTerm(){
      var value=parseFactor();
      while(currentToken()==="*"||currentToken()==="/"){
        var operator=consumeToken();
        var nextValue=parseFactor();
        if(operator==="*")value=value*nextValue;
        else if(operator==="/")value=nextValue===0?0:value/nextValue;
      }
      return value;
    }
    function parseExpressionLevel(){
      var value=parseTerm();
      while(currentToken()==="+"||currentToken()==="-"){
        var operator=consumeToken();
        var nextValue=parseTerm();
        if(operator==="+")value=value+nextValue;
        else if(operator==="-")value=value-nextValue;
      }
      return value;
    }
    var result=parseExpressionLevel();
    return isNaN(result)?0:result;
  }

  function calculateSum(rows,expression){
    if(!expression)return 0;
    var total=0;
    rows.forEach(function(row){total+=calculateExpression(row,expression);});
    return total;
  }

  function calculateAverage(rows,columnName){
    if(!columnName)return 0;
    var total=0;
    var count=0;
    rows.forEach(function(row){
      var value=getNumberValue(row,columnName);
      if(row[columnName]!==null&&row[columnName]!==undefined&&row[columnName]!==""){
        total+=value;
        count+=1;
      }
    });
    return count===0?0:total/count;
  }

  function calculateMax(rows,columnName){
    if(!columnName)return 0;
    var max=null;
    rows.forEach(function(row){
      if(row[columnName]!==null&&row[columnName]!==undefined&&row[columnName]!==""){
        var value=getNumberValue(row,columnName);
        if(max===null||value>max)max=value;
      }
    });
    return max===null?0:max;
  }

  function calculateMin(rows,columnName){
    if(!columnName)return 0;
    var min=null;
    rows.forEach(function(row){
      if(row[columnName]!==null&&row[columnName]!==undefined&&row[columnName]!==""){
        var value=getNumberValue(row,columnName);
        if(min===null||value<min)min=value;
      }
    });
    return min===null?0:min;
  }

  function calculateGroupData(rows,columnName,aggregateExpression){
    if(!enableGroupBy||!columnName)return{values:[],counts:[],aggregates:[],json:[]};
    var map={};
    var order=[];
    rows.forEach(function(row){
      if(!row||!Object.prototype.hasOwnProperty.call(row,columnName))return;
      var value=row[columnName];
      if(value===null||value===undefined||value==="")return;
      value=typeof value==="object"?JSON.stringify(value):String(value);
      value=value.trim();
      if(value==="")return;
      if(!map[value]){
        map[value]={value:value,count:0,aggregate:0};
        order.push(value);
      }
      map[value].count+=1;
      map[value].aggregate+=aggregateExpression?calculateExpression(row,aggregateExpression):0;
    });
    var values=[];
    var counts=[];
    var aggregates=[];
    var json=[];
    order.forEach(function(key){
      values.push(map[key].value);
      counts.push(map[key].count);
      aggregates.push(map[key].aggregate);
      json.push({value:map[key].value,count:map[key].count,aggregate:map[key].aggregate});
    });
    return{values:values,counts:counts,aggregates:aggregates,json:json};
  }

  function calculateDistinctValues(rows,columnName){
    if(!enableDistinct||!columnName)return[];
    var seen={};
    var values=[];
    rows.forEach(function(row){
      if(!row||!Object.prototype.hasOwnProperty.call(row,columnName))return;
      var value=row[columnName];
      if(value===null||value===undefined||value==="")return;
      value=typeof value==="object"?JSON.stringify(value):String(value);
      value=value.trim();
      if(value===""||seen[value])return;
      seen[value]=true;
      values.push(value);
    });
    return values;
  }

  function calculateBalanceSummary(rows){
    var summary={positive:0,negative:0,result:0,totalRows:0};
    if(!enableBalanceSummary||!balanceTypeColumn||!balanceAmountColumn)return summary;
    var positiveKey=normalizeText(balancePositiveValue);
    var negativeKey=normalizeText(balanceNegativeValue);
    rows.forEach(function(row){
      if(!row)return;
      if(!Object.prototype.hasOwnProperty.call(row,balanceTypeColumn))return;
      if(!Object.prototype.hasOwnProperty.call(row,balanceAmountColumn))return;
      var typeValue=normalizeText(row[balanceTypeColumn]);
      var amount=getNumberValue(row,balanceAmountColumn);
      summary.totalRows+=1;
      if(positiveKey&&typeValue===positiveKey)summary.positive+=amount;
      if(negativeKey&&typeValue===negativeKey)summary.negative+=amount;
    });
    summary.result=summary.positive-summary.negative;
    return summary;
  }

  function uniqueColumns(columns){
    var seen={};
    var result=[];
    columns.forEach(function(column){
      column=String(column||"").trim();
      if(column&&!seen[column]){
        seen[column]=true;
        result.push(column);
      }
    });
    return result;
  }

  function fetchBalanceSummaryAllRows(supabase){
    if(!enableBalanceSummary||!balanceTypeColumn||!balanceAmountColumn||!balanceAllRows)return Promise.resolve(null);
    var selectedColumns=uniqueColumns([balanceTypeColumn,balanceAmountColumn]).join(",");
    var allRows=[];
    var from=0;
    var pageLimit=balancePageSize;
    if(pageLimit>1000)pageLimit=1000;

    function fetchPage(){
      var to=from+pageLimit-1;
      var query=supabase.from(tableName).select(selectedColumns,{count:"exact"});
      query=applyFilters(query,filterLogic);
      query=applyTextSearch(query);
      query=query.range(from,to);

      return query.then(function(result){
        if(result.error)throw result.error;
        var data=result.data||[];
        var total=typeof result.count==="number"?result.count:null;
        allRows=allRows.concat(data);

        if(total!==null&&allRows.length>=total)return calculateBalanceSummary(allRows);
        if(data.length===0)return calculateBalanceSummary(allRows);

        from+=data.length;
        return fetchPage();
      });
    }

    return fetchPage();
  }

  function publishRows(rows,totalCount,balanceSummary){
    var rowsJsonList=rows.map(function(row){return JSON.stringify(row);});
    var group1=calculateGroupData(rows,groupByColumn1,groupAggregateColumn1);
    var group2=calculateGroupData(rows,groupByColumn2,groupAggregateColumn2);
    var group3=calculateGroupData(rows,groupByColumn3,groupAggregateColumn3);
    var distinctValues=calculateDistinctValues(rows,distinctColumn);
    var total=typeof totalCount==="number"?totalCount:rows.length;
    var totalPages=pageSize>0?Math.ceil(total/pageSize):1;
    var hasMore=pageSize>0?page<totalPages:false;
    var balance=balanceSummary||calculateBalanceSummary(rows);

    instance.publishState("success",true);
    instance.publishState("rows_json",JSON.stringify(rows));
    instance.publishState("rows_json_list",rowsJsonList);
    instance.publishState("count",rows.length);
    instance.publishState("total_count",total);
    instance.publishState("current_page",page);
    instance.publishState("total_pages",totalPages);
    instance.publishState("has_more",hasMore);
    instance.publishState("grouped_by_1",group1.values);
    instance.publishState("grouped_by_2",group2.values);
    instance.publishState("grouped_by_3",group3.values);
    instance.publishState("grouped_by_1_count",group1.counts);
    instance.publishState("grouped_by_2_count",group2.counts);
    instance.publishState("grouped_by_3_count",group3.counts);
    instance.publishState("grouped_by_1_aggregate",group1.aggregates);
    instance.publishState("grouped_by_2_aggregate",group2.aggregates);
    instance.publishState("grouped_by_3_aggregate",group3.aggregates);
    instance.publishState("grouped_by_1_json",JSON.stringify(group1.json));
    instance.publishState("grouped_by_2_json",JSON.stringify(group2.json));
    instance.publishState("grouped_by_3_json",JSON.stringify(group3.json));
    instance.publishState("distinct_values",distinctValues);
    instance.publishState("distinct_count",distinctValues.length);
    instance.publishState("balance_positive_sum",balance.positive);
    instance.publishState("balance_negative_sum",balance.negative);
    instance.publishState("balance_result",balance.result);
    instance.publishState("balance_total_rows",balance.totalRows);
    instance.publishState("result_sum_column_1",calculateSum(rows,properties.sum_column_1));
    instance.publishState("result_sum_column_2",calculateSum(rows,properties.sum_column_2));
    instance.publishState("result_sum_column_3",calculateSum(rows,properties.sum_column_3));
    instance.publishState("result_media",calculateAverage(rows,properties.media_column));
    instance.publishState("result_maximo",calculateMax(rows,properties.maximo_column));
    instance.publishState("result_minimo",calculateMin(rows,properties.minimo_column));
    instance.publishState("error_message","");
    instance.publishState("is_loading",false);

    publishDebug({
      success:true,
      returned_rows:rows.length,
      total_count:total,
      total_pages:totalPages,
      has_more:hasMore,
      distinct_count:distinctValues.length,
      balance_positive_sum:balance.positive,
      balance_negative_sum:balance.negative,
      balance_result:balance.result,
      balance_total_rows:balance.totalRows,
      balance_all_rows:balanceAllRows
    });
  }

  function subscribeRealtime(supabase,refreshRows){
    var channelKey=[
      tableName,selectColumns,filterLogic,JSON.stringify(filters),advancedFiltersJson||"",
      orderColumn||"",String(ascending),String(limit),String(page),String(pageSize),
      String(enableTextSearch),searchText||"",searchColumns||"",
      String(enableGroupBy),groupByColumn1||"",groupByColumn2||"",groupByColumn3||"",
      groupAggregateColumn1||"",groupAggregateColumn2||"",groupAggregateColumn3||"",
      String(enableDistinct),distinctColumn||"",
      String(enableBalanceSummary),balanceTypeColumn||"",balanceAmountColumn||"",
      balancePositiveValue||"",balanceNegativeValue||"",String(balanceAllRows),String(balancePageSize),
      properties.sum_column_1||"",properties.sum_column_2||"",properties.sum_column_3||"",
      properties.media_column||"",properties.maximo_column||"",properties.minimo_column||""
    ].join("|");

    if(instance.data.getRowChannel&&instance.data.getRowChannelKey===channelKey)return;
    removeRealtimeChannel(supabase);

    if(!instance.data.getRowInstanceKey){
      instance.data.getRowInstanceKey=String(Date.now())+"-"+String(Math.random()).slice(2);
    }

    instance.data.getRowChannelKey=channelKey;

    var channelName=[
      "supabubble-get-row",
      tableName,
      instance.data.getRowInstanceKey,
      requestId,
      String(Date.now()),
      String(Math.random()).slice(2)
    ].join("-");

    try{
      instance.data.getRowChannel=supabase
        .channel(channelName)
        .on("postgres_changes",{event:"*",schema:"public",table:tableName},function(payload){refreshRows(false);})
        .subscribe();
    }catch(error){
      instance.data.getRowChannel=null;
      instance.data.getRowChannelKey="";
      setError("Erro ao iniciar realtime: "+error.message,true);
    }
  }

  if(!tableName){
    setError("Informe o nome da tabela.",true);
    return;
  }

  debugInfo={
    table:tableName,
    select_columns:selectColumns,
    filter_logic:filterLogic,
    fixed_filters:filters,
    advanced_filters_json:advancedFiltersJson||"",
    enabled_text_search:enableTextSearch,
    search_text:searchText,
    search_columns:searchColumns,
    enabled_group_by:enableGroupBy,
    group_by_columns:[groupByColumn1,groupByColumn2,groupByColumn3],
    group_by_column_a:groupByColumn1,
    group_aggregate_columns:[groupAggregateColumn1,groupAggregateColumn2,groupAggregateColumn3],
    enabled_distinct:enableDistinct,
    distinct_column:distinctColumn,
    enabled_balance_summary:enableBalanceSummary,
    balance_type_column:balanceTypeColumn,
    balance_amount_column:balanceAmountColumn,
    balance_positive_value:balancePositiveValue,
    balance_negative_value:balanceNegativeValue,
    balance_all_rows:balanceAllRows,
    balance_page_size:balancePageSize,
    page:page,
    page_size:pageSize,
    limit:limit
  };

  instance.publishState("is_loading",true);
  instance.publishState("success",false);
  instance.publishState("error_message","");
  publishDebug({success:false,status:"loading"});

  waitForSupabase(function(supabase){
    function fetchRows(showLoading){
      if(showLoading===true)instance.publishState("is_loading",true);

      var query=supabase.from(tableName).select(selectColumns,{count:"exact"});
      query=applyFilters(query,filterLogic);
      query=applyTextSearch(query);

      if(orderColumn)query=query.order(orderColumn,{ascending:ascending});

      if(pageSize>0){
        var from=(page-1)*pageSize;
        var to=from+pageSize-1;
        query=query.range(from,to);
      }else if(limit!==null&&limit!==undefined&&limit!==""){
        query=query.limit(Number(limit));
      }

      query.then(function(result){
        if(instance.data.getRowRequestId!==requestId)return;
        if(result.error){
          setError("Erro ao consultar dados: "+result.error.message,true);
          return;
        }

        if(enableBalanceSummary&&balanceAllRows){
          fetchBalanceSummaryAllRows(supabase).then(function(balanceSummary){
            if(instance.data.getRowRequestId!==requestId)return;
            publishRows(result.data||[],result.count,balanceSummary);
          }).catch(function(error){
            setError("Erro ao calcular resumo financeiro: "+error.message,true);
          });
          return;
        }

        publishRows(result.data||[],result.count,null);
      }).catch(function(error){
        setError("Erro inesperado: "+error.message,true);
      });
    }

    fetchRows(true);

    if(enableRealtime)subscribeRealtime(supabase,fetchRows);
    else removeRealtimeChannel(supabase);
  },20);
}