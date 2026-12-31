"use strict";
const common_vendor = require("../../common/vendor.js");
const SelectMultiple = () => "../select-multiple/select-multiple.js";
const _sfc_main = {
  components: {
    SelectMultiple
  },
  name: "DynamicFormDialog",
  props: {
    value: {
      type: Boolean,
      default: false
    },
    butVisible: {
      type: Boolean,
      default: false
    },
    title: {
      type: String,
      default: "表单"
    },
    formSchema: {
      type: Object,
      default: null
    },
    formTypeCode: {
      type: String,
      required: true
    },
    initialData: {
      type: Object,
      default: () => ({})
    },
    formAction: {
      type: String,
      default: "add"
    },
    actionUrl: {
      type: String,
      default: ""
    },
    saveLoading: {
      type: Boolean,
      default: false
    },
    submitLoading: {
      type: Boolean,
      default: false
    },
    simulateLoading: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      showBatchDatePicker: false,
      batchStartDate: "",
      batchEndDate: "",
      batchPickerShow: false,
      batchPickerType: "start",
      batchDatePickerParams: {
        year: true,
        month: true,
        day: true
      },
      formData: {},
      formRules: {},
      formLayoutGroups: [],
      formFields: [],
      selectShow: {},
      subRemoteSelectVisible: false,
      subRemote: {
        keyword: "",
        currentField: null,
        arrayFieldName: "",
        itemIndex: -1,
        options: [],
        loading: false,
        selectedValue: "",
        pageIndex: 1,
        pageSize: 20,
        total: 0,
        mode: "single",
        isTopLevel: false,
        cascaderData: {
          companies: [],
          selectedCompany: null,
          selectedDept: null
        }
      },
      datePickerShow: false,
      datePickerParams: {
        year: true,
        month: true,
        day: true
      },
      dateRange: 0,
      currentDateField: null,
      timePickerShow: false,
      timePickerParams: {
        hour: true,
        minute: true,
        second: false
      },
      currentTimeField: null,
      subDatePickerShow: {},
      subDatePickerParams: {
        year: true,
        month: true,
        day: true
      },
      currentSubDateInfo: {
        fieldName: "",
        itemIndex: -1,
        subField: null
      },
      subDateTimePickerShow: {},
      subDateTimePickerParams: {
        year: true,
        month: true,
        day: true,
        hour: true,
        minute: true,
        second: false
      },
      currentSubDateTimeInfo: {
        fieldName: "",
        itemIndex: -1,
        subField: null
      },
      subTimePickerShow: {},
      subTimePickerParams: {
        hour: true,
        minute: true,
        second: false
      },
      currentSubTimeInfo: {
        fieldName: "",
        itemIndex: -1,
        subField: null,
        range: ""
      },
      saveLoadingLocal: false,
      submitLoadingLocal: false,
      simulateLoadingLocal: false,
      fileDir: "oa"
    };
  },
  computed: {
    // 这里会在json表单设定watch属性时触发带入值，displayNameKey属性会在showSubRemoteSelect方法时带入值
    watchHandlerMap() {
      return {
        watchEmployeeChange: (arrayItem, empData) => {
          const emp = empData.raw || empData;
          this.$set(arrayItem, "employee_name", emp.employee_name || "");
          this.$set(arrayItem, "card", emp.card || "");
          this.$set(arrayItem, "current_company_id", emp.companys && emp.companys.company_id || "");
          this.$set(arrayItem, "current_company_name", emp.companys && emp.companys.company_name || "");
          this.$set(arrayItem, "current_department_id", emp.departments && emp.departments.department_id || "");
          this.$set(arrayItem, "current_department_name", emp.departments && emp.departments.department_name || "");
          this.$set(arrayItem, "current_position_id", emp.positions && emp.positions.position_id || "");
          this.$set(arrayItem, "current_position_name", emp.positions && emp.positions.position_name || "");
        },
        watchHandoverEmployeeChange: (arrayItem, empData) => {
          const emp = empData.raw || empData;
          this.$set(arrayItem, "handover_person_name", emp.employee_name || "");
        },
        // 加班单选择回调（改为分钟）
        onOvertimeSelected: (arrayItem, overtimeData) => {
          const over = overtimeData.raw || overtimeData;
          this.$set(arrayItem, "remaining_minutes", over && over.remaining_minutes || 0);
        }
      };
    }
  },
  watch: {
    formSchema: {
      immediate: true,
      deep: true,
      handler: "initForm"
    },
    initialData: {
      immediate: true,
      deep: true,
      handler: "handleInitialData"
    },
    saveLoading(val) {
      this.saveLoadingLocal = val;
    },
    submitLoading(val) {
      this.submitLoadingLocal = val;
    },
    simulateLoading(val) {
      this.simulateLoadingLocal = val;
    },
    value(newVal) {
      if (newVal && this.formSchema)
        this.$nextTick(() => this.initForm());
    }
  },
  methods: {
    onMultiSelectChange(fieldName, ids, names) {
      if (ids !== null) {
        this.$set(this.formData, fieldName, ids);
      }
      if (names !== void 0) {
        this.$set(this.formData, fieldName + "_label", names);
        this.$set(this.formData, "employee_names", names);
      }
      this.$nextTick(() => {
        if (this.$refs.uForm && typeof this.$refs.uForm.clearValidate === "function") {
          try {
            this.$refs.uForm.clearValidate([fieldName, fieldName + "_label"]);
          } catch (e) {
            common_vendor.index.__f__("warn", "at components/dynamic-form-dialog/dynamic-form-dialog.vue:618", "clearValidate error", e);
          }
        }
      });
    },
    async loadRemoteDefaultLabels() {
      const remoteFields = this.formSchema.fields.filter(
        (f) => this.isSelectField(f) && f.action && this.formData[f.name] && this.formData[f.name] !== ""
      );
      for (const field of remoteFields) {
        const value = this.formData[field.name];
        try {
          const res = await vk.callFunction({
            url: field.action,
            data: {
              pageSize: 200,
              ...field.actionData || {}
            }
          });
          if (res.code === 0) {
            const rows = res.rows || res.data || [];
            const valueKey = field.props && field.props.value || "value";
            const labelKey = field.props && field.props.label || "label";
            const matched = rows.find((item) => item[valueKey] == value);
            if (matched) {
              const displayKey = this.getDisplayKeyForField(field);
              const label = matched[labelKey] || matched.name || matched.title || "";
              this.$set(this.formData, displayKey, label);
            }
          }
        } catch (e) {
          common_vendor.index.__f__("error", "at components/dynamic-form-dialog/dynamic-form-dialog.vue:650", `加载字段 ${field.name} 默认标签失败`, e);
        }
      }
    },
    isSelectField(field) {
      const types = ["select", "remote-select", "table-select", "cascader"];
      return types.includes(field.type) || !!field.displayNameKey;
    },
    isSubSelectField(subField) {
      const types = ["select", "remote-select", "table-select", "cascader"];
      return types.includes(subField.type) || !!subField.displayNameKey;
    },
    showTopSelectPicker(field) {
      this.subRemote = {
        keyword: "",
        currentField: field,
        selectedValue: this.formData[field.name] || "",
        arrayFieldName: "",
        itemIndex: -1,
        options: [],
        loading: false,
        pageIndex: 1,
        pageSize: 20,
        total: 0,
        mode: field.type === "cascader" ? "cascader" : "single",
        isTopLevel: true,
        cascaderData: {
          companies: [],
          selectedCompany: null,
          selectedDept: null
        }
      };
      if (field.options && Array.isArray(field.options)) {
        const valueKey = field.valueName || "value";
        const labelKey = field.labelName || "label";
        this.subRemote.options = field.options.map((opt) => ({
          value: opt[valueKey] !== void 0 && opt[valueKey] !== null ? opt[valueKey] : opt.value,
          label: opt[labelKey] !== void 0 && opt[labelKey] !== null ? opt[labelKey] : opt.label,
          raw: opt
        }));
        this.subRemote.total = this.subRemote.options.length;
        this.subRemoteSelectVisible = true;
        return;
      }
      if (field.action) {
        this.fetchSubRemoteOptions();
        this.subRemoteSelectVisible = true;
      } else {
        common_vendor.index.showToast({
          title: "无数据源",
          icon: "none"
        });
      }
    },
    showSubRemoteSelect(subField, arrayFieldName, itemIndex) {
      const isCascader = subField.type === "cascader";
      const arrayItem = this.formData[arrayFieldName][itemIndex];
      this.subRemote = {
        keyword: "",
        currentField: subField,
        arrayFieldName,
        itemIndex,
        options: [],
        loading: false,
        selectedValue: isCascader ? null : arrayItem[subField.key] || "",
        pageIndex: 1,
        pageSize: 20,
        total: 0,
        mode: isCascader ? "cascader" : "single",
        isTopLevel: false,
        cascaderData: {
          companies: [],
          selectedCompany: null,
          selectedDept: null
        }
      };
      this.subRemoteSelectVisible = true;
      if (isCascader) {
        this.fetchCascaderData();
      } else {
        this.fetchSubRemoteOptions();
      }
    },
    async fetchSubRemoteOptions() {
      const {
        currentField
      } = this.subRemote;
      if (!currentField)
        return;
      const localOptions = currentField.options || currentField.data;
      if (localOptions && Array.isArray(localOptions)) {
        const valueKey = currentField.valueName || "value";
        const labelKey = currentField.labelName || "label";
        this.subRemote.options = localOptions.map((opt) => ({
          value: opt[valueKey] !== void 0 && opt[valueKey] !== null ? opt[valueKey] : opt.value,
          label: opt[labelKey] !== void 0 && opt[labelKey] !== null ? opt[labelKey] : opt.label,
          raw: opt
        }));
        this.subRemote.total = this.subRemote.options.length;
        this.subRemote.loading = false;
        return;
      }
      if (!currentField.action)
        return;
      this.subRemote.loading = true;
      try {
        const params = {
          pageIndex: this.subRemote.pageIndex,
          pageSize: this.subRemote.pageSize
        };
        if (this.subRemote.keyword)
          params.keyword = this.subRemote.keyword;
        if (currentField.actionData) {
          Object.assign(params, currentField.actionData);
        }
        const res = await vk.callFunction({
          url: currentField.action,
          data: params
        });
        if (res.code === 0) {
          const rows = res.rows || res.data || [];
          let valueKey = currentField.props && currentField.props.value || "value";
          let labelKey = currentField.props && currentField.props.label || "label";
          if (currentField.columns && Array.isArray(currentField.columns)) {
            const idCol = currentField.columns.find((c) => c.idKey === true);
            if (idCol && idCol.key)
              valueKey = idCol.key;
            const nameCol = currentField.columns.find((c) => c.nameKey === true);
            if (nameCol && nameCol.key)
              labelKey = nameCol.key;
          }
          this.subRemote.options = rows.map((item) => {
            let val = item[valueKey];
            let lbl = item[labelKey];
            if (val === void 0 || val === null) {
              val = item.value !== void 0 ? item.value : item.employee_id || item._id || item.position_id || item.department_id || "";
            }
            if (lbl === void 0 || lbl === null) {
              lbl = item.name !== void 0 ? item.name : item.employee_name || item.position_name || item.department_name || item.title || "";
            }
            return {
              value: val,
              label: lbl,
              raw: item
            };
          });
          this.subRemote.total = res.total || 0;
        }
      } catch (e) {
        common_vendor.index.__f__("error", "at components/dynamic-form-dialog/dynamic-form-dialog.vue:817", "获取远程选项失败", e);
      } finally {
        this.subRemote.loading = false;
      }
    },
    async fetchCascaderData() {
      this.subRemote.loading = true;
      try {
        const action = this.subRemote.currentField.action;
        const res = await vk.callFunction({
          url: action,
          data: {
            pageSize: 500
          }
        });
        if (res.code === 0) {
          const companies = (res.rows || []).map((company) => ({
            value: company.department_id || company.company_id,
            label: company.department_name || company.company_name,
            children: (company.children || []).map((dept) => ({
              value: dept.department_id,
              label: dept.department_name
            }))
          }));
          this.subRemote.cascaderData.companies = companies;
        }
      } catch (e) {
        common_vendor.index.__f__("error", "at components/dynamic-form-dialog/dynamic-form-dialog.vue:844", "获取级联数据失败", e);
      } finally {
        this.subRemote.loading = false;
      }
    },
    selectCascaderCompany(company) {
      this.subRemote.cascaderData.selectedCompany = company;
      this.subRemote.cascaderData.selectedDept = null;
    },
    selectCascaderDept(dept) {
      this.subRemote.cascaderData.selectedDept = dept;
      const {
        arrayFieldName,
        itemIndex,
        currentField,
        isTopLevel
      } = this.subRemote;
      if (isTopLevel) {
        const company = this.subRemote.cascaderData.selectedCompany;
        this.$set(this.formData, currentField.name, [company.value, dept.value]);
        const displayKey = this.getDisplayKeyForField(currentField);
        this.$set(this.formData, displayKey, company.label + " / " + dept.label);
      } else {
        const arrayItem = this.formData[arrayFieldName][itemIndex];
        const company = this.subRemote.cascaderData.selectedCompany;
        this.$set(arrayItem, currentField.key, [company.value, dept.value]);
        if (currentField.displayNameKey) {
          this.$set(arrayItem, currentField.displayNameKey, company.label + " / " + dept.label);
        }
        this.$set(arrayItem, "new_company_id", company.value);
        this.$set(arrayItem, "new_company_name", company.label);
        this.$set(arrayItem, "new_department_id", dept.value);
        this.$set(arrayItem, "new_department_name", dept.label);
      }
      this.subRemoteSelectVisible = false;
    },
    onSubRemoteSearch() {
      this.subRemote.pageIndex = 1;
      this.fetchSubRemoteOptions();
    },
    selectSubRemoteItem(item) {
      const {
        arrayFieldName,
        itemIndex,
        currentField,
        isTopLevel
      } = this.subRemote;
      const raw = item.raw || item;
      if (isTopLevel) {
        this.$set(this.formData, currentField.name, item.value);
        const displayKey = this.getDisplayKeyForField(currentField);
        this.$set(this.formData, displayKey, item.label || raw[currentField.displayNameKey] || "");
      } else {
        const arrayItem = this.formData[arrayFieldName][itemIndex];
        this.$set(arrayItem, currentField.key, item.value);
        if (currentField.displayNameKey) {
          this.$set(arrayItem, currentField.displayNameKey, item.label || raw[currentField.displayNameKey] || "");
        } else {
          this.$set(arrayItem, currentField.key + "_label", item.label);
        }
        if (currentField.watch && this.watchHandlerMap[currentField.watch]) {
          this.watchHandlerMap[currentField.watch](arrayItem, item);
        }
      }
      this.subRemoteSelectVisible = false;
    },
    isItemBatchDisabled(item, subFieldKey) {
      return this.formTypeCode === "LEAVE_APPLICATION" && item.batchGenerated === true;
    },
    getDisplayKeyForField(field) {
      return field.displayNameKey || field.name + "_label";
    },
    getDisplayKey(field) {
      return field.displayNameKey || field.key + "_label";
    },
    openBatchDatePicker(field) {
      this.currentBatchField = field;
      this.showBatchDatePicker = true;
    },
    onBatchDatePickerShow(type) {
      this.batchPickerType = type;
      this.batchPickerShow = true;
    },
    onBatchDateConfirm(e) {
      const dateStr = `${e.year}-${e.month}-${e.day}`;
      if (this.batchPickerType === "start") {
        this.batchStartDate = dateStr;
      } else {
        this.batchEndDate = dateStr;
      }
      this.batchPickerShow = false;
    },
    generateBatchDates() {
      if (!this.batchStartDate || !this.batchEndDate) {
        common_vendor.index.showToast({
          title: "请选择起止日期",
          icon: "none"
        });
        return;
      }
      const start = new Date(this.batchStartDate.replace(/-/g, "/"));
      const end = new Date(this.batchEndDate.replace(/-/g, "/"));
      if (end < start) {
        common_vendor.index.showToast({
          title: "结束日期不能早于开始日期",
          icon: "none"
        });
        return;
      }
      this.clearArray("items");
      const startItem = {
        leave_date: this.batchStartDate,
        morning_range: ["08:30", "12:00"],
        afternoon_range: ["13:30", "18:00"],
        batchGenerated: true
      };
      const endItem = {
        leave_date: this.batchEndDate,
        morning_range: ["08:30", "12:00"],
        afternoon_range: ["13:30", "18:00"],
        batchGenerated: true
      };
      if (!this.formData.items)
        this.$set(this.formData, "items", []);
      this.formData.items.push(startItem, endItem);
      const diffTime = Math.abs(end - start);
      const diffDays = Math.ceil(diffTime / (1e3 * 60 * 60 * 24)) + 1;
      const totalMinutes = diffDays * 8 * 60;
      this.$set(this.formData, "total_minutes", String(totalMinutes));
      this.showBatchDatePicker = false;
      common_vendor.index.showToast({
        title: `已生成首尾明细，共 ${vk.myfn.formatMinutes(totalMinutes)}`,
        icon: "success"
      });
    },
    filterNumberInput(rawValue) {
      let value = rawValue;
      let filtered = value.replace(/[^\d.]/g, "");
      const dotIndex = filtered.indexOf(".");
      if (dotIndex !== -1) {
        filtered = filtered.substring(0, dotIndex + 1) + filtered.substring(dotIndex + 1).replace(/\./g, "");
      }
      if (filtered.startsWith("."))
        filtered = "0" + filtered;
      if (filtered.length > 1 && filtered[0] === "0" && filtered[1] !== ".") {
        filtered = filtered.replace(/^0+/, "") || "0";
      }
      if (filtered === ".")
        filtered = "0.";
      return filtered;
    },
    onNumberInput(fieldName, e) {
      let value = "";
      if (typeof e === "string") {
        value = e;
      } else if (e && e.detail && e.detail.value !== void 0) {
        value = e.detail.value;
      } else if (e && e.target && e.target.value !== void 0) {
        value = e.target.value;
      }
      const filtered = this.filterNumberInput(value);
      this.$forceUpdate();
      this.$nextTick(() => {
        this.$set(this.formData, fieldName, filtered);
        this.calcAutoTotal();
      });
    },
    onArrayNumberInput(fieldName, itemIndex, subFieldKey, e) {
      let value = "";
      if (typeof e === "string") {
        value = e;
      } else if (e && e.detail && e.detail.value !== void 0) {
        value = e.detail.value;
      } else if (e && e.target && e.target.value !== void 0) {
        value = e.target.value;
      }
      const filtered = this.filterNumberInput(value);
      this.$forceUpdate();
      this.$nextTick(() => {
        this.$set(this.formData[fieldName][itemIndex], subFieldKey, filtered);
        this.calcAutoTotal();
      });
    },
    timeToMinutes(timeStr) {
      if (!timeStr)
        return null;
      const [h, m] = timeStr.split(":").map(Number);
      return h * 60 + m;
    },
    checkArrayUniqueness(arr, columns, newItem) {
      for (const col of columns) {
        if (col.isUnique) {
          const key = col.key;
          const newValue = newItem[key];
          if (newValue === void 0 || newValue === "" || newValue === null)
            continue;
          const exists = arr.some(
            (item, idx) => item !== newItem && String(item[key]) === String(newValue)
          );
          if (exists) {
            return col.title || col.key;
          }
        }
      }
      return false;
    },
    validateArrayUniqueness() {
      const arrayFields = this.formSchema.fields.filter((f) => f.type === "array<object>");
      for (const field of arrayFields) {
        const arr = this.formData[field.name] || [];
        const cols = field.columns || [];
        for (let i = 0; i < arr.length; i++) {
          const conflict = this.checkArrayUniqueness(
            arr.filter((_, idx) => idx !== i),
            cols,
            arr[i]
          );
          if (conflict) {
            common_vendor.index.showToast({
              title: `"${conflict}"存在重复`,
              icon: "none"
            });
            return false;
          }
        }
      }
      return true;
    },
    validateTimeRanges() {
      const arrayFields = this.formSchema.fields.filter((f) => f.type === "array<object>");
      for (const field of arrayFields) {
        const arr = this.formData[field.name] || [];
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          for (const col of field.columns) {
            if (col.type === "time" && col.isRange) {
              const range = item[col.key];
              if (!Array.isArray(range))
                continue;
              const [start, end] = range;
              if (!start || !end)
                continue;
              if (start >= end) {
                common_vendor.index.showToast({
                  title: `第${i + 1}项"${col.title}"开始时间必须早于结束时间`,
                  icon: "none"
                });
                return false;
              }
              if (col.allowedRangeStart && col.allowedRangeEnd) {
                const startMins = this.timeToMinutes(start);
                const endMins = this.timeToMinutes(end);
                const minStart = this.timeToMinutes(col.allowedRangeStart);
                const maxEnd = this.timeToMinutes(col.allowedRangeEnd);
                if (startMins < minStart || endMins > maxEnd) {
                  common_vendor.index.showToast({
                    title: `第${i + 1}项"${col.title}"时间必须在 ${col.allowedRangeStart}-${col.allowedRangeEnd} 之间`,
                    icon: "none"
                  });
                  return false;
                }
              }
            }
          }
        }
      }
      return true;
    },
    validateArrayItemsRequired() {
      const arrayFields = this.formSchema.fields.filter((f) => f.type === "array<object>");
      for (const field of arrayFields) {
        const arr = this.formData[field.name] || [];
        if (field.required && arr.length === 0) {
          common_vendor.index.showToast({
            title: `${field.label}至少需要一条明细`,
            icon: "none"
          });
          return false;
        }
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          if (!field.columns)
            continue;
          for (const col of field.columns) {
            if (col.required) {
              const value = item[col.key];
              if (col.type === "time" && col.isRange) {
                if (!Array.isArray(value) || value.length !== 2 || !value[0] || !value[1]) {
                  common_vendor.index.showToast({
                    title: `第${i + 1}项"${col.title}"为必填，请完善`,
                    icon: "none"
                  });
                  return false;
                }
              } else {
                if (value === void 0 || value === null || value === "") {
                  common_vendor.index.showToast({
                    title: `第${i + 1}项"${col.title}"为必填`,
                    icon: "none"
                  });
                  return false;
                }
              }
            }
          }
        }
      }
      return true;
    },
    validateNumberLimits() {
      const topFields = this.formSchema.fields.filter((f) => f.type === "number");
      for (const field of topFields) {
        const val = parseFloat(this.formData[field.name]);
        if (isNaN(val))
          continue;
        if (field.min !== void 0 && val < field.min) {
          common_vendor.index.showToast({
            title: `"${field.label}"不能小于${field.min}`,
            icon: "none"
          });
          return false;
        }
        if (field.max !== void 0 && val > field.max) {
          common_vendor.index.showToast({
            title: `"${field.label}"不能大于${field.max}`,
            icon: "none"
          });
          return false;
        }
        if (field.maxFromField) {
          const maxVal = parseFloat(this.formData[field.maxFromField]);
          if (!isNaN(maxVal) && val > maxVal) {
            common_vendor.index.showToast({
              title: `"${field.label}"不能超过${vk.myfn.formatMinutes(maxVal)}`,
              icon: "none"
            });
            return false;
          }
        }
      }
      const arrayFields = this.formSchema.fields.filter((f) => f.type === "array<object>");
      for (const field of arrayFields) {
        const arr = this.formData[field.name] || [];
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          if (!field.columns)
            continue;
          for (const col of field.columns) {
            if (col.type === "number") {
              const val = parseFloat(item[col.key]);
              if (isNaN(val))
                continue;
              if (col.min !== void 0 && val < col.min) {
                common_vendor.index.showToast({
                  title: `第${i + 1}项"${col.title}"不能小于${col.min}`,
                  icon: "none"
                });
                return false;
              }
              if (col.maxFromField) {
                const maxVal = parseFloat(item[col.maxFromField]);
                if (!isNaN(maxVal) && val > maxVal) {
                  common_vendor.index.showToast({
                    title: `第${i + 1}项"${col.title}"不能超过${maxVal}`,
                    icon: "none"
                  });
                  return false;
                }
              }
            }
          }
        }
      }
      return true;
    },
    initForm() {
      if (!this.formSchema || !this.formSchema.fields)
        return;
      this.initFormData();
      this.initFormRules();
      this.initFormLayout();
      this.formFields = this.formSchema.fields;
      this.$nextTick(() => {
        this.loadRemoteDefaultLabels();
      });
    },
    initFormData() {
      if (!this.formSchema || !this.formSchema.fields)
        return;
      const formData = {};
      this.formSchema.fields.forEach((field) => {
        if (field.type === "file" || field.type === "array<object>") {
          formData[field.name] = [];
        } else if (field.type === "time" && field.isRange) {
          formData[field.name] = ["", ""];
        } else {
          formData[field.name] = field.defaultValue !== void 0 && field.defaultValue !== null ? field.defaultValue : "";
        }
        if (this.isSelectField(field)) {
          const displayKey = this.getDisplayKeyForField(field);
          if (!(displayKey in formData)) {
            formData[displayKey] = "";
          }
        }
      });
      if (this.initialData && this.initialData.form_data) {
        Object.assign(formData, this.initialData.form_data);
      }
      this.formData = formData;
      this.initSelectShow();
      this.syncSelectLabels();
      this.$nextTick(() => this.calcAutoTotal());
    },
    initSelectShow() {
      const show = {};
      this.formSchema.fields.forEach((field) => {
        if (field.type === "select")
          show[field.name] = false;
      });
      this.selectShow = show;
    },
    initFormRules() {
      if (!this.formSchema || !this.formSchema.fields)
        return;
      const rules = {};
      this.formSchema.fields.forEach((field) => {
        const fieldRules = [];
        if (field.required) {
          if (field.type === "file" || field.type === "array<object>") {
            fieldRules.push({
              validator: (rule, value, callback) => {
                if (!value || Array.isArray(value) && value.length === 0) {
                  return new Error(`${field.label}是必填项`);
                }
                return true;
              },
              trigger: ["change", "blur"]
            });
          } else if (field.type === "number") {
            fieldRules.push({
              validator: (rule, value, callback) => {
                if (value === void 0 || value === null || value === "") {
                  return new Error(`${field.label}是必填项`);
                }
                return true;
              },
              trigger: ["blur", "change"]
            });
          } else {
            fieldRules.push({
              required: true,
              message: `${field.label}是必填项`,
              trigger: ["blur", "change"]
            });
          }
        }
        if (fieldRules.length > 0)
          rules[field.name] = fieldRules;
      });
      this.formRules = rules;
      this.$nextTick(() => {
        if (this.$refs.uForm)
          this.$refs.uForm.setRules(this.formRules);
      });
    },
    initFormLayout() {
      if (this.formSchema && this.formSchema.layout && this.formSchema.layout.groups) {
        this.formLayoutGroups = this.formSchema.layout.groups;
      } else {
        this.formLayoutGroups = [{
          title: "",
          fields: this.formSchema && this.formSchema.fields ? this.formSchema.fields.map((f) => f.name) : []
        }];
      }
    },
    getGroupFields(group) {
      if (!group.fields || !this.formSchema || !this.formSchema.fields)
        return [];
      return this.formSchema.fields.filter((f) => group.fields.includes(f.name));
    },
    syncSelectLabels() {
      if (!this.formSchema || !this.formSchema.fields)
        return;
      this.formSchema.fields.forEach((field) => {
        if (this.isSelectField(field) && field.options) {
          const value = this.formData[field.name];
          const displayKey = this.getDisplayKeyForField(field);
          if (value != null && value !== "" && !this.formData[displayKey]) {
            const option = field.options.find((o) => o.value == value);
            if (option) {
              this.$set(this.formData, displayKey, option.label);
            }
          }
        }
      });
    },
    normalizeArrayFields() {
      if (!this.formSchema)
        return;
      const arrayFields = this.formSchema.fields.filter((f) => f.type === "array<object>");
      arrayFields.forEach((field) => {
        const arr = this.formData[field.name];
        if (!Array.isArray(arr))
          return;
        const columns = field.columns || [];
        arr.forEach((item) => {
          columns.forEach((col) => {
            if (col.type === "time" && col.isRange) {
              if (!Array.isArray(item[col.key]) || item[col.key].length !== 2) {
                this.$set(item, col.key, ["", ""]);
              }
            }
          });
        });
      });
    },
    handleInitialData(initialData) {
      if (initialData && initialData.form_data) {
        Object.assign(this.formData, initialData.form_data);
        this.syncSelectLabels();
        this.normalizeArrayFields();
        this.$nextTick(() => this.calcAutoTotal());
      }
    },
    showDatePicker(field) {
      this.currentDateField = field.name;
      this.dateRange = field.day || 0;
      this.datePickerShow = true;
    },
    onDateConfirm(e) {
      if (this.currentDateField && e) {
        const {
          year,
          month,
          day
        } = e;
        const dateStr = `${year}-${month}-${day}`;
        if (this.dateRange > 0) {
          const selected = new Date(year, month - 1, day);
          const now = /* @__PURE__ */ new Date();
          const before = new Date(now.getTime() - this.dateRange * 24 * 3600 * 1e3);
          if (selected < before || selected > now) {
            common_vendor.index.showToast({
              title: `只能选择最近${this.dateRange}天的日期`,
              icon: "none"
            });
            return;
          }
        }
        this.formData[this.currentDateField] = dateStr;
      }
    },
    showTimePicker(fieldName) {
      this.currentTimeField = fieldName;
      this.timePickerShow = true;
    },
    onTimeConfirm(e) {
      if (this.currentTimeField && e) {
        const h = e.hour.toString().padStart(2, "0");
        const m = e.minute.toString().padStart(2, "0");
        this.formData[this.currentTimeField] = `${h}:${m}`;
        this.calcAutoTotal();
      }
      this.timePickerShow = false;
    },
    showSubDatePicker(fieldName, itemIndex, subField) {
      this.currentSubDateInfo = {
        fieldName,
        itemIndex,
        subField
      };
      const key = `${fieldName}_${itemIndex}_${subField.key}`;
      this.$set(this.subDatePickerShow, key, true);
    },
    onSubDateConfirm(e) {
      const {
        fieldName,
        itemIndex,
        subField
      } = this.currentSubDateInfo;
      if (!fieldName)
        return;
      const item = this.formData[fieldName][itemIndex];
      const dateStr = `${e.year}-${e.month}-${e.day}`;
      this.$set(item, subField.key, dateStr);
      this.subDatePickerShow[`${fieldName}_${itemIndex}_${subField.key}`] = false;
      this.calcAutoTotal();
    },
    showSubDateTimePicker(fieldName, itemIndex, subField) {
      this.currentSubDateTimeInfo = {
        fieldName,
        itemIndex,
        subField
      };
      const key = `${fieldName}_${itemIndex}_${subField.key}`;
      this.$set(this.subDateTimePickerShow, key, true);
    },
    onSubDateTimeConfirm(e) {
      const {
        fieldName,
        itemIndex,
        subField
      } = this.currentSubDateTimeInfo;
      if (!fieldName)
        return;
      const item = this.formData[fieldName][itemIndex];
      const dateStr = `${e.year}-${e.month}-${e.day} ${e.hour}:${e.minute}`;
      this.$set(item, subField.key, dateStr);
      this.subDateTimePickerShow[`${fieldName}_${itemIndex}_${subField.key}`] = false;
      this.calcAutoTotal();
    },
    showSubTimePicker(fieldName, itemIndex, subField, range) {
      this.currentSubTimeInfo = {
        fieldName,
        itemIndex,
        subField,
        range
      };
      const key = `${fieldName}_${itemIndex}_${subField.key}_${range}`;
      this.$set(this.subTimePickerShow, key, true);
    },
    onSubTimeConfirm(e) {
      const {
        fieldName,
        itemIndex,
        subField,
        range
      } = this.currentSubTimeInfo;
      if (!fieldName)
        return;
      const item = this.formData[fieldName][itemIndex];
      const timeStr = `${e.hour}:${e.minute}`;
      const idx = range === "start" ? 0 : 1;
      if (!Array.isArray(item[subField.key])) {
        this.$set(item, subField.key, ["", ""]);
      }
      this.$set(item[subField.key], idx, timeStr);
      this.subTimePickerShow[`${fieldName}_${itemIndex}_${subField.key}_${range}`] = false;
      this.calcAutoTotal();
    },
    // ========== 自动计算总时长（统一为分钟） ==========
    calcAutoTotal() {
      const type = this.formTypeCode;
      const formData = this.formData;
      const itemsField = "items";
      const totalField = "total_minutes";
      if ([
        "LEAVE_APPLICATION",
        "OVERTIME_APPLICATION",
        "COMPENSATORY_APPLICATION",
        "BUSINESS_TRIP_APPLICATION",
        "OUTING_APPLICATION"
      ].includes(type)) {
        let totalMinutes = 0;
        if (type === "LEAVE_APPLICATION" || type === "OVERTIME_APPLICATION") {
          const items = formData[itemsField];
          if (!Array.isArray(items))
            return;
          totalMinutes = this.computeTotalMinutes(items);
        } else if (type === "COMPENSATORY_APPLICATION") {
          const deduct = parseFloat(formData.deduct_minutes);
          totalMinutes = deduct || 0;
        } else if (type === "BUSINESS_TRIP_APPLICATION") {
          const items = formData[itemsField];
          if (!Array.isArray(items))
            return;
          items.forEach((item) => {
            const start = item.start_time;
            const end = item.end_time;
            if (start && end) {
              const startDate = new Date(start.replace(/-/g, "/"));
              const endDate = new Date(end.replace(/-/g, "/"));
              if (!isNaN(startDate) && !isNaN(endDate)) {
                totalMinutes += Math.max(0, (endDate - startDate) / 6e4);
              }
            }
          });
        } else if (type === "OUTING_APPLICATION") {
          const start = formData.start_time;
          const end = formData.end_time;
          if (start && end) {
            const [sh, sm] = start.split(":").map(Number);
            const [eh, em] = end.split(":").map(Number);
            totalMinutes = eh * 60 + em - (sh * 60 + sm);
          }
        }
        this.$set(formData, totalField, Math.max(0, Math.round(totalMinutes)).toString());
        return;
      }
      if (type === "REIMBURSEMENT_APPLICATION") {
        const items = formData[itemsField];
        if (!Array.isArray(items))
          return;
        let total = 0;
        items.forEach((item) => {
          const val = parseFloat(item.expense_amount);
          if (!isNaN(val))
            total += val;
        });
        this.$set(formData, "total_detail_amount", (Math.round(total * 100) / 100).toString());
        return;
      }
      if (type === "WORK_CLOTHES_APPLICATION" || type === "RECRUITMENT_APPLICATION") {
        const items = formData[itemsField];
        if (!Array.isArray(items))
          return;
        let total = 0;
        items.forEach((item) => {
          total += parseInt(item.quantity) || 0;
        });
        this.$set(formData, "total_quantity", total.toString());
        return;
      }
    },
    _calcRangeMinutes(range, toMinutes) {
      if (Array.isArray(range) && range.length === 2) {
        const startMins = toMinutes(range[0]);
        const endMins = toMinutes(range[1]);
        if (endMins > startMins)
          return endMins - startMins;
      }
      return 0;
    },
    computeTotalMinutes(items) {
      if (!Array.isArray(items) || items.length === 0)
        return 0;
      const toMinutes = (timeStr) => {
        if (!timeStr)
          return 0;
        const parts = timeStr.split(":");
        const hours = parseInt(parts[0], 10) || 0;
        const minutes = parseInt(parts[1], 10) || 0;
        const seconds = parts[2] ? parseInt(parts[2], 10) : 0;
        return hours * 60 + minutes + Math.round(seconds / 60);
      };
      const hasBatchItems = items.some((item) => item.batchGenerated === true);
      if (hasBatchItems) {
        const batchItems = items.filter((item) => item.batchGenerated === true);
        const dates = batchItems.map((item) => item.leave_date).filter((date) => date).map((date) => new Date(date.replace(/-/g, "/")));
        if (dates.length === 0) {
          let totalMinutes2 = 0;
          for (const item of items) {
            totalMinutes2 += this._calcRangeMinutes(item.morning_range, toMinutes);
            totalMinutes2 += this._calcRangeMinutes(item.afternoon_range, toMinutes);
          }
          return Math.max(0, totalMinutes2);
        }
        const minDate = new Date(Math.min(...dates));
        const maxDate = new Date(Math.max(...dates));
        const diffDays = Math.round((maxDate - minDate) / (1e3 * 60 * 60 * 24)) + 1;
        const baseMinutes = diffDays * 8 * 60;
        let extraMinutes = 0;
        items.forEach((item) => {
          if (!item.batchGenerated) {
            extraMinutes += this._calcRangeMinutes(item.morning_range, toMinutes);
            extraMinutes += this._calcRangeMinutes(item.afternoon_range, toMinutes);
          }
        });
        return Math.max(0, baseMinutes + extraMinutes);
      }
      let totalMinutes = 0;
      for (const item of items) {
        totalMinutes += this._calcRangeMinutes(item.morning_range, toMinutes);
        totalMinutes += this._calcRangeMinutes(item.afternoon_range, toMinutes);
      }
      return Math.max(0, totalMinutes);
    },
    getFileMediaType(accept) {
      if (!accept)
        return "all";
      if (accept.includes("image"))
        return "image";
      if (accept.includes("video"))
        return "video";
      return "all";
    },
    async onFileSelect(e, fieldName) {
      if (!e.tempFilePaths || e.tempFilePaths.length === 0)
        return;
      try {
        common_vendor.index.showLoading({
          title: "上传中...",
          mask: true
        });
        for (let i = 0; i < e.tempFilePaths.length; i++) {
          const tempFilePath = e.tempFilePaths[i];
          const fileInfo = e.tempFiles[i] || {};
          const fileName = fileInfo.name || this.getFileNameFromPath(tempFilePath);
          const fileSize = fileInfo.size || 0;
          const timestamp = Date.now();
          const random = Math.floor(Math.random() * 1e4);
          const ext = fileName.split(".").pop() || "file";
          const cloudPath = `public/${this.fileDir}/${timestamp}_${random}.${ext}`;
          const uploadOptionsRes = await vk.callFunction({
            url: "common/pub/getUploadFileOptions/index",
            data: {
              cloudPath
            }
          });
          if (uploadOptionsRes.code !== 0) {
            throw new Error(uploadOptionsRes.msg || "获取上传参数失败");
          }
          const uploadOptions = uploadOptionsRes.rows;
          await new Promise((resolve, reject) => {
            common_vendor.index.uploadFile({
              ...uploadOptions.uploadFileOptions,
              filePath: tempFilePath,
              name: "file",
              success: (res) => {
                if (res.statusCode === 200)
                  resolve(res);
                else
                  reject(new Error(`上传失败: ${res.statusCode}`));
              },
              fail: reject
            });
          });
          const fileUrl = `https://tdhstorage.cntdh.net/${cloudPath}`;
          if (!this.formData[fieldName]) {
            this.$set(this.formData, fieldName, []);
          }
          this.formData[fieldName].push({
            name: fileName,
            size: fileSize,
            url: fileUrl,
            fileID: cloudPath,
            path: fileUrl,
            cloudPath,
            ext
          });
        }
        common_vendor.index.hideLoading();
        common_vendor.index.showToast({
          title: "上传成功",
          icon: "success"
        });
      } catch (error) {
        common_vendor.index.hideLoading();
        common_vendor.index.__f__("error", "at components/dynamic-form-dialog/dynamic-form-dialog.vue:1674", "文件上传失败:", error);
        common_vendor.index.showToast({
          title: "上传失败: " + (error.message || "未知错误"),
          icon: "none"
        });
      }
    },
    getFileNameFromPath(filePath) {
      if (!filePath)
        return "未命名文件";
      const parts = filePath.split("/");
      return parts[parts.length - 1];
    },
    onFileUploadSuccess(e, fieldName) {
      common_vendor.index.__f__("log", "at components/dynamic-form-dialog/dynamic-form-dialog.vue:1688", "文件上传成功回调:", e);
    },
    onFileUploadFail(err) {
      common_vendor.index.__f__("error", "at components/dynamic-form-dialog/dynamic-form-dialog.vue:1691", "文件上传失败:", err);
      common_vendor.index.showToast({
        title: "上传失败",
        icon: "none"
      });
    },
    onFilePickerInput(val, fieldName) {
      if (Array.isArray(val) && val.length > 0) {
        const hasTempPath = val.some(
          (file) => file.url && file.url.startsWith("http://tmp/")
        );
        if (hasTempPath)
          return;
      }
      this.$set(this.formData, fieldName, val);
    },
    async onFileDelete(e, fieldName) {
      try {
        const fileInfo = this.formData[fieldName][e.index];
        if (fileInfo.cloudPath || fileInfo.fileID) {
          const cloudPath = fileInfo.cloudPath || fileInfo.fileID;
          await vk.myfn.deleteFile(fileInfo);
        }
        this.formData[fieldName].splice(e.index, 1);
        common_vendor.index.showToast({
          title: "删除成功",
          icon: "success"
        });
      } catch (error) {
        common_vendor.index.__f__("error", "at components/dynamic-form-dialog/dynamic-form-dialog.vue:1719", "删除文件失败:", error);
        common_vendor.index.showToast({
          title: "删除失败",
          icon: "none"
        });
      }
    },
    handleFilePreview(file, fieldName) {
      this.$emit("preview-file", {
        url: file.url,
        name: this.getFileName(file),
        size: file.size,
        type: file.mimetype || this.getFileTypeFromName(file)
      });
    },
    downloadFile(file) {
      this.$emit("download-file", file);
    },
    getFileName(file) {
      if (file.name)
        return file.name;
      if (file.url) {
        const clean = file.url.split(/[?#]/)[0];
        return clean.split("/").pop() || "未命名文件";
      }
      return "未命名文件";
    },
    getFileTypeFromName(file) {
      const name = this.getFileName(file);
      const ext = name.split(".").pop().toLowerCase();
      const map = {
        jpg: "image",
        jpeg: "image",
        png: "image",
        gif: "image",
        bmp: "image",
        pdf: "pdf"
      };
      return map[ext] || "unknown";
    },
    formatFileSize(bytes) {
      if (!bytes)
        return "0 B";
      const k = 1024;
      const sizes = ["B", "KB", "MB", "GB"];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
    },
    addArrayItem(field) {
      if (!this.formData[field.name])
        this.$set(this.formData, field.name, []);
      const item = {};
      if (field.columns) {
        field.columns.forEach((sub) => {
          if (sub.type === "time" && sub.isRange) {
            item[sub.key] = ["", ""];
          } else {
            item[sub.key] = sub.defaultValue !== void 0 ? sub.defaultValue : "";
          }
          if (sub.displayNameKey)
            item[sub.displayNameKey] = "";
        });
      }
      const conflict = this.checkArrayUniqueness(
        this.formData[field.name],
        field.columns,
        item
      );
      if (conflict) {
        common_vendor.index.showToast({
          title: `"${conflict}"不能重复添加`,
          icon: "none"
        });
        return;
      }
      this.formData[field.name].push(item);
      this.calcAutoTotal();
    },
    removeArrayItem(fieldName, index) {
      if (this.formData[fieldName]) {
        this.formData[fieldName].splice(index, 1);
      }
      this.calcAutoTotal();
    },
    moveArrayItem(fieldName, index, direction) {
      const arr = this.formData[fieldName];
      if (!arr || arr.length <= 1)
        return;
      const newIndex = index + direction;
      if (newIndex < 0 || newIndex >= arr.length)
        return;
      [arr[index], arr[newIndex]] = [arr[newIndex], arr[index]];
    },
    clearArray(fieldName) {
      this.formData[fieldName] = [];
      this.calcAutoTotal();
    },
    async handleSave(status) {
      try {
        this.saveLoadingLocal = true;
        const valid = await this.$refs.uForm.validate();
        if (!valid)
          return;
        if (!this.validateArrayUniqueness())
          return;
        if (!this.validateTimeRanges())
          return;
        if (!this.validateArrayItemsRequired())
          return;
        if (!this.validateNumberLimits())
          return;
        const data = this.processFormData();
        if (status)
          data.status = status;
        this.$emit("save", data);
      } catch (e) {
        common_vendor.index.showToast({
          title: "请完善表单信息",
          icon: "none"
        });
      } finally {
        this.saveLoadingLocal = false;
      }
    },
    async handleSubmit() {
      try {
        const valid = await this.$refs.uForm.validate();
        if (!valid)
          return;
        if (!this.validateArrayUniqueness())
          return;
        if (!this.validateTimeRanges())
          return;
        if (!this.validateArrayItemsRequired())
          return;
        if (!this.validateNumberLimits())
          return;
        this.submitLoadingLocal = true;
        const data = this.processFormData();
        data.status = "pending";
        this.$emit("submit", data);
      } catch (e) {
        common_vendor.index.showToast({
          title: "请完善表单信息",
          icon: "none"
        });
      } finally {
        this.submitLoadingLocal = false;
      }
    },
    async handleSimulate() {
      try {
        const valid = await this.$refs.uForm.validate();
        if (!valid)
          return;
        if (!this.validateArrayUniqueness())
          return;
        if (!this.validateTimeRanges())
          return;
        if (!this.validateArrayItemsRequired())
          return;
        if (!this.validateNumberLimits())
          return;
        this.simulateLoadingLocal = true;
        const data = this.processFormData();
        this.$emit("simulate", data);
      } catch (e) {
        common_vendor.index.showToast({
          title: "请完善表单信息",
          icon: "none"
        });
      } finally {
        this.simulateLoadingLocal = false;
      }
    },
    handleCancel() {
      this.$emit("cancel");
      this.$emit("input", false);
    },
    processFormData() {
      const clonedData = JSON.parse(JSON.stringify(this.formData));
      this.formSchema.fields.forEach((field) => {
        if (field.type === "number") {
          const val = clonedData[field.name];
          if (val !== void 0 && val !== null && val !== "") {
            clonedData[field.name] = Number(val);
          }
        }
      });
      const arrayFields = this.formSchema.fields.filter((f) => f.type === "array<object>");
      arrayFields.forEach((field) => {
        const arr = clonedData[field.name];
        if (Array.isArray(arr)) {
          arr.forEach((item) => {
            (field.columns || []).forEach((col) => {
              if (col.type === "number") {
                const val = item[col.key];
                if (val !== void 0 && val !== null && val !== "") {
                  item[col.key] = Number(val);
                }
              }
            });
          });
        }
      });
      if (clonedData.items && Array.isArray(clonedData.items) && this.formTypeCode == "TRANSFER_APPLY") {
        const allowedKeys = [
          "employee_id",
          "employee_name",
          "current_company_id",
          "current_company_name",
          "current_department_id",
          "current_department_name",
          "current_position_id",
          "current_position_name",
          "new_company_department",
          "new_company_id",
          "new_company_name",
          "new_department_id",
          "new_department_name",
          "new_position_id",
          "new_position_name",
          "remarks"
        ];
        clonedData.items = clonedData.items.map((item) => {
          const clean = {};
          allowedKeys.forEach((key) => {
            if (item.hasOwnProperty(key))
              clean[key] = item[key];
          });
          return clean;
        });
      }
      return {
        form_type_code: this.formTypeCode,
        form_data: clonedData
      };
    }
  }
};
if (!Array) {
  const _easycom_u_input2 = common_vendor.resolveComponent("u-input");
  const _easycom_u_form_item2 = common_vendor.resolveComponent("u-form-item");
  const _component_SelectMultiple = common_vendor.resolveComponent("SelectMultiple");
  const _easycom_uni_file_picker2 = common_vendor.resolveComponent("uni-file-picker");
  const _easycom_u_icon2 = common_vendor.resolveComponent("u-icon");
  const _easycom_u_button2 = common_vendor.resolveComponent("u-button");
  const _easycom_u_empty2 = common_vendor.resolveComponent("u-empty");
  const _easycom_u_form2 = common_vendor.resolveComponent("u-form");
  const _easycom_u_picker2 = common_vendor.resolveComponent("u-picker");
  const _easycom_u_search2 = common_vendor.resolveComponent("u-search");
  const _easycom_u_loading2 = common_vendor.resolveComponent("u-loading");
  const _easycom_u_popup2 = common_vendor.resolveComponent("u-popup");
  (_easycom_u_input2 + _easycom_u_form_item2 + _component_SelectMultiple + _easycom_uni_file_picker2 + _easycom_u_icon2 + _easycom_u_button2 + _easycom_u_empty2 + _easycom_u_form2 + _easycom_u_picker2 + _easycom_u_search2 + _easycom_u_loading2 + _easycom_u_popup2)();
}
const _easycom_u_input = () => "../../uni_modules/vk-uview-ui/components/u-input/u-input.js";
const _easycom_u_form_item = () => "../../uni_modules/vk-uview-ui/components/u-form-item/u-form-item.js";
const _easycom_uni_file_picker = () => "../../uni_modules/uni-file-picker/components/uni-file-picker/uni-file-picker.js";
const _easycom_u_icon = () => "../../uni_modules/vk-uview-ui/components/u-icon/u-icon.js";
const _easycom_u_button = () => "../../uni_modules/vk-uview-ui/components/u-button/u-button.js";
const _easycom_u_empty = () => "../../uni_modules/vk-uview-ui/components/u-empty/u-empty.js";
const _easycom_u_form = () => "../../uni_modules/vk-uview-ui/components/u-form/u-form.js";
const _easycom_u_picker = () => "../../uni_modules/vk-uview-ui/components/u-picker/u-picker.js";
const _easycom_u_search = () => "../../uni_modules/vk-uview-ui/components/u-search/u-search.js";
const _easycom_u_loading = () => "../../uni_modules/vk-uview-ui/components/u-loading/u-loading.js";
const _easycom_u_popup = () => "../../uni_modules/vk-uview-ui/components/u-popup/u-popup.js";
if (!Math) {
  (_easycom_u_input + _easycom_u_form_item + _easycom_uni_file_picker + _easycom_u_icon + _easycom_u_button + _easycom_u_empty + _easycom_u_form + _easycom_u_picker + _easycom_u_search + _easycom_u_loading + _easycom_u_popup)();
}
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return common_vendor.e({
    a: common_vendor.f($data.formLayoutGroups, (group, groupIndex, i0) => {
      return common_vendor.e({
        a: group.title
      }, group.title ? {
        b: common_vendor.t(group.title)
      } : {}, {
        c: common_vendor.f($options.getGroupFields(group), (field, k1, i1) => {
          return common_vendor.e({
            a: field.type === "text"
          }, field.type === "text" ? common_vendor.e({
            b: field.name === "total_minutes"
          }, field.name === "total_minutes" ? {
            c: common_vendor.t(_ctx.vk.myfn.formatMinutes($data.formData[field.name]))
          } : {
            d: "2b16f33b-2-" + i0 + "-" + i1 + "," + ("2b16f33b-1-" + i0 + "-" + i1),
            e: common_vendor.o(($event) => $data.formData[field.name] = $event, field.name),
            f: common_vendor.p({
              placeholder: field.placeholder || "请输入",
              disabled: field.disabled,
              type: field.inputType || "text",
              maxlength: field.maxLength,
              clearable: true,
              modelValue: $data.formData[field.name]
            })
          }, {
            g: "2b16f33b-1-" + i0 + "-" + i1 + ",2b16f33b-0",
            h: common_vendor.p({
              label: field.label,
              prop: field.name,
              required: field.required
            })
          }) : field.type === "number" ? {
            j: common_vendor.o((e) => $options.onNumberInput(field.name, e), field.name),
            k: "2b16f33b-4-" + i0 + "-" + i1 + "," + ("2b16f33b-3-" + i0 + "-" + i1),
            l: common_vendor.o(($event) => $data.formData[field.name] = $event, field.name),
            m: common_vendor.p({
              placeholder: field.placeholder || "请输入数字",
              disabled: field.disabled,
              type: "number",
              clearable: true,
              modelValue: $data.formData[field.name]
            }),
            n: "2b16f33b-3-" + i0 + "-" + i1 + ",2b16f33b-0",
            o: common_vendor.p({
              label: field.label,
              prop: field.name,
              required: field.required
            })
          } : $options.isSelectField(field) && field.multiple ? {
            q: common_vendor.o((val) => _ctx.$set($data.formData, field.name, val), field.name),
            r: common_vendor.o((val) => _ctx.$set($data.formData, field.name + "_label", val), field.name),
            s: "2b16f33b-6-" + i0 + "-" + i1 + "," + ("2b16f33b-5-" + i0 + "-" + i1),
            t: common_vendor.p({
              modelValue: $data.formData[field.name],
              namesValue: $data.formData[field.name + "_label"],
              field,
              disabled: field.disabled
            }),
            v: "2b16f33b-5-" + i0 + "-" + i1 + ",2b16f33b-0",
            w: common_vendor.p({
              label: field.label,
              prop: field.name + "_label",
              required: field.required
            })
          } : $options.isSelectField(field) ? {
            y: common_vendor.o(($event) => $options.showTopSelectPicker(field), field.name),
            z: "2b16f33b-8-" + i0 + "-" + i1 + "," + ("2b16f33b-7-" + i0 + "-" + i1),
            A: common_vendor.o(($event) => $data.formData[$options.getDisplayKeyForField(field)] = $event, field.name),
            B: common_vendor.p({
              type: "select",
              placeholder: field.placeholder || "请选择",
              disabled: field.disabled,
              clearable: true,
              modelValue: $data.formData[$options.getDisplayKeyForField(field)]
            }),
            C: "2b16f33b-9-" + i0 + "-" + i1 + "," + ("2b16f33b-7-" + i0 + "-" + i1),
            D: common_vendor.o(($event) => $data.formData[field.name] = $event, field.name),
            E: common_vendor.p({
              type: "text",
              modelValue: $data.formData[field.name]
            }),
            F: "2b16f33b-7-" + i0 + "-" + i1 + ",2b16f33b-0",
            G: common_vendor.p({
              label: field.label,
              prop: field.name,
              required: field.required
            })
          } : field.type === "textarea" ? {
            I: "2b16f33b-11-" + i0 + "-" + i1 + "," + ("2b16f33b-10-" + i0 + "-" + i1),
            J: common_vendor.o(($event) => $data.formData[field.name] = $event, field.name),
            K: common_vendor.p({
              placeholder: field.placeholder || "请输入",
              disabled: field.disabled,
              type: field.type,
              height: field.rows ? field.rows * 40 : 120,
              maxlength: field.maxLength,
              modelValue: $data.formData[field.name]
            }),
            L: "2b16f33b-10-" + i0 + "-" + i1 + ",2b16f33b-0",
            M: common_vendor.p({
              label: field.label,
              prop: field.name,
              required: field.required
            })
          } : field.type === "date" ? {
            O: common_vendor.o(($event) => $options.showDatePicker(field), field.name),
            P: "2b16f33b-13-" + i0 + "-" + i1 + "," + ("2b16f33b-12-" + i0 + "-" + i1),
            Q: common_vendor.o(($event) => $data.formData[field.name] = $event, field.name),
            R: common_vendor.p({
              type: "select",
              placeholder: field.placeholder || "请选择日期",
              disabled: field.disabled,
              clearable: true,
              modelValue: $data.formData[field.name]
            }),
            S: "2b16f33b-12-" + i0 + "-" + i1 + ",2b16f33b-0",
            T: common_vendor.p({
              label: field.label,
              prop: field.name,
              required: field.required
            })
          } : field.type === "time" ? {
            V: common_vendor.o(($event) => $options.showTimePicker(field.name), field.name),
            W: "2b16f33b-15-" + i0 + "-" + i1 + "," + ("2b16f33b-14-" + i0 + "-" + i1),
            X: common_vendor.o(($event) => $data.formData[field.name] = $event, field.name),
            Y: common_vendor.p({
              type: "select",
              placeholder: field.placeholder || "请选择时间",
              disabled: field.disabled,
              clearable: true,
              modelValue: $data.formData[field.name]
            }),
            Z: "2b16f33b-14-" + i0 + "-" + i1 + ",2b16f33b-0",
            aa: common_vendor.p({
              label: field.label,
              prop: field.name,
              required: field.required
            })
          } : field.type === "file" ? {
            ac: common_vendor.sr("fileUploadRef", "2b16f33b-17-" + i0 + "-" + i1 + "," + ("2b16f33b-16-" + i0 + "-" + i1), {
              "f": 1
            }),
            ad: common_vendor.o((val) => $options.onFilePickerInput(val, field.name), field.name),
            ae: common_vendor.o((e) => $options.onFileSelect(e, field.name), field.name),
            af: common_vendor.o((e) => $options.onFileUploadSuccess(e, field.name), field.name),
            ag: common_vendor.o($options.onFileUploadFail, field.name),
            ah: common_vendor.o((e) => $options.onFileDelete(e, field.name), field.name),
            ai: "2b16f33b-17-" + i0 + "-" + i1 + "," + ("2b16f33b-16-" + i0 + "-" + i1),
            aj: common_vendor.p({
              disabled: field.disabled,
              value: $data.formData[field.name],
              limit: field.maxCount || 10,
              ["del-icon"]: true,
              ["auto-upload"]: false,
              ["disable-preview"]: true,
              dir: $data.fileDir,
              ["file-mediatype"]: $options.getFileMediaType(field.accept)
            }),
            ak: common_vendor.f($data.formData[field.name], (file, index, i2) => {
              return common_vendor.e({
                a: "2b16f33b-18-" + i0 + "-" + i1 + "-" + i2 + "," + ("2b16f33b-16-" + i0 + "-" + i1),
                b: common_vendor.t($options.getFileName(file)),
                c: file.size
              }, file.size ? {
                d: common_vendor.t($options.formatFileSize(file.size))
              } : {}, {
                e: common_vendor.o(($event) => $options.handleFilePreview(file, field.name), index),
                f: common_vendor.o(($event) => $options.downloadFile(file), index),
                g: "2b16f33b-19-" + i0 + "-" + i1 + "-" + i2 + "," + ("2b16f33b-16-" + i0 + "-" + i1),
                h: common_vendor.o(($event) => $options.handleFilePreview(file, field.name), index),
                i: "2b16f33b-20-" + i0 + "-" + i1 + "-" + i2 + "," + ("2b16f33b-16-" + i0 + "-" + i1),
                j: index
              });
            }),
            al: common_vendor.p({
              name: "file-text"
            }),
            am: common_vendor.p({
              type: "primary",
              size: "mini"
            }),
            an: common_vendor.p({
              type: "text",
              size: "mini",
              plain: true
            }),
            ao: "2b16f33b-16-" + i0 + "-" + i1 + ",2b16f33b-0",
            ap: common_vendor.p({
              label: field.label,
              prop: field.name,
              required: field.required
            })
          } : field.type === "array<object>" ? common_vendor.e({
            ar: common_vendor.o(($event) => $options.addArrayItem(field), field.name),
            as: "2b16f33b-22-" + i0 + "-" + i1 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
            at: common_vendor.p({
              type: "primary",
              size: "mini"
            }),
            av: $props.formTypeCode === "LEAVE_APPLICATION" && field.name === "items"
          }, $props.formTypeCode === "LEAVE_APPLICATION" && field.name === "items" ? {
            aw: "2b16f33b-24-" + i0 + "-" + i1 + "," + ("2b16f33b-23-" + i0 + "-" + i1),
            ax: common_vendor.p({
              name: "calendar",
              size: "25"
            }),
            ay: common_vendor.o(($event) => $options.openBatchDatePicker(field), field.name),
            az: "2b16f33b-23-" + i0 + "-" + i1 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
            aA: common_vendor.p({
              type: "primary",
              size: "mini"
            })
          } : {}, {
            aB: field.showClear !== false
          }, field.showClear !== false ? {
            aC: common_vendor.o(($event) => $options.clearArray(field.name), field.name),
            aD: "2b16f33b-25-" + i0 + "-" + i1 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
            aE: common_vendor.p({
              type: "error",
              size: "mini"
            })
          } : {}, {
            aF: common_vendor.f($data.formData[field.name], (item, index, i2) => {
              return common_vendor.e({
                a: common_vendor.t(index + 1),
                b: field.showSort !== false && index > 0 && !item.batchGenerated && !$data.formData[field.name][index - 1].batchGenerated
              }, field.showSort !== false && index > 0 && !item.batchGenerated && !$data.formData[field.name][index - 1].batchGenerated ? {
                c: common_vendor.o(($event) => $options.moveArrayItem(field.name, index, -1), index),
                d: "2b16f33b-26-" + i0 + "-" + i1 + "-" + i2 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                e: common_vendor.p({
                  type: "text",
                  size: "mini"
                })
              } : {}, {
                f: field.showSort !== false && index < $data.formData[field.name].length - 1 && !item.batchGenerated && !$data.formData[field.name][index + 1].batchGenerated
              }, field.showSort !== false && index < $data.formData[field.name].length - 1 && !item.batchGenerated && !$data.formData[field.name][index + 1].batchGenerated ? {
                g: common_vendor.o(($event) => $options.moveArrayItem(field.name, index, 1), index),
                h: "2b16f33b-27-" + i0 + "-" + i1 + "-" + i2 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                i: common_vendor.p({
                  type: "text",
                  size: "mini"
                })
              } : {}, {
                j: !item.batchGenerated
              }, !item.batchGenerated ? {
                k: common_vendor.o(($event) => $options.removeArrayItem(field.name, index), index),
                l: "2b16f33b-28-" + i0 + "-" + i1 + "-" + i2 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                m: common_vendor.p({
                  type: "text",
                  size: "mini"
                })
              } : {}, {
                n: item.batchGenerated
              }, item.batchGenerated ? {
                o: common_vendor.t(index == 0 ? "开始日期" : "结束日期")
              } : {}, {
                p: common_vendor.f(field.columns, (subField, k3, i3) => {
                  return common_vendor.e({
                    a: subField.show === false
                  }, subField.show === false ? {} : $options.isSubSelectField(subField) ? common_vendor.e({
                    c: subField.required
                  }, subField.required ? {} : {}, {
                    d: common_vendor.t(subField.title),
                    e: common_vendor.o(($event) => $options.showSubRemoteSelect(subField, field.name, index), subField.key),
                    f: "2b16f33b-29-" + i0 + "-" + i1 + "-" + i2 + "-" + i3 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                    g: common_vendor.o(($event) => item[$options.getDisplayKey(subField)] = $event, subField.key),
                    h: common_vendor.p({
                      type: "select",
                      placeholder: subField.placeholder || "请选择",
                      disabled: subField.disabled,
                      size: "mini",
                      clearable: true,
                      modelValue: item[$options.getDisplayKey(subField)]
                    })
                  }) : subField.type === "date" && subField.dateType === "datetime" ? common_vendor.e({
                    j: subField.required
                  }, subField.required ? {} : {}, {
                    k: common_vendor.t(subField.title),
                    l: common_vendor.o(($event) => $options.showSubDateTimePicker(field.name, index, subField), subField.key),
                    m: "2b16f33b-30-" + i0 + "-" + i1 + "-" + i2 + "-" + i3 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                    n: common_vendor.o(($event) => item[subField.key] = $event, subField.key),
                    o: common_vendor.p({
                      type: "select",
                      placeholder: subField.placeholder || "请选择日期",
                      disabled: subField.disabled,
                      clearable: true,
                      modelValue: item[subField.key]
                    })
                  }) : subField.type === "date" ? common_vendor.e({
                    q: subField.required
                  }, subField.required ? {} : {}, {
                    r: common_vendor.t(subField.title),
                    s: common_vendor.o(($event) => !$options.isItemBatchDisabled(item, subField.key) && $options.showSubDatePicker(field.name, index, subField), subField.key),
                    t: "2b16f33b-31-" + i0 + "-" + i1 + "-" + i2 + "-" + i3 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                    v: common_vendor.o(($event) => item[subField.key] = $event, subField.key),
                    w: common_vendor.p({
                      type: "select",
                      placeholder: subField.placeholder || "请选择日期",
                      disabled: subField.disabled,
                      clearable: true,
                      modelValue: item[subField.key]
                    })
                  }) : subField.type === "time" && subField.isRange ? common_vendor.e({
                    y: subField.required
                  }, subField.required ? {} : {}, {
                    z: common_vendor.t(subField.title),
                    A: common_vendor.o(($event) => !$options.isItemBatchDisabled(item, subField.key) && $options.showSubTimePicker(field.name, index, subField, "start"), subField.key),
                    B: "2b16f33b-32-" + i0 + "-" + i1 + "-" + i2 + "-" + i3 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                    C: common_vendor.o(($event) => item[subField.key][0] = $event, subField.key),
                    D: common_vendor.p({
                      type: "select",
                      placeholder: subField.startPlaceholder || "开始",
                      clearable: true,
                      modelValue: item[subField.key][0]
                    }),
                    E: common_vendor.o(($event) => !$options.isItemBatchDisabled(item, subField.key) && $options.showSubTimePicker(field.name, index, subField, "end"), subField.key),
                    F: "2b16f33b-33-" + i0 + "-" + i1 + "-" + i2 + "-" + i3 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                    G: common_vendor.o(($event) => item[subField.key][1] = $event, subField.key),
                    H: common_vendor.p({
                      type: "select",
                      placeholder: subField.endPlaceholder || "结束",
                      clearable: true,
                      modelValue: item[subField.key][1]
                    })
                  }) : subField.type === "text" ? common_vendor.e({
                    J: subField.required
                  }, subField.required ? {} : {}, {
                    K: common_vendor.t(subField.title),
                    L: "2b16f33b-34-" + i0 + "-" + i1 + "-" + i2 + "-" + i3 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                    M: common_vendor.o(($event) => item[subField.key] = $event, subField.key),
                    N: common_vendor.p({
                      placeholder: subField.placeholder || "请输入",
                      disabled: subField.disabled,
                      type: subField.type,
                      size: "mini",
                      clearable: true,
                      modelValue: item[subField.key]
                    })
                  }) : subField.type === "number" ? common_vendor.e({
                    P: subField.required
                  }, subField.required ? {} : {}, {
                    Q: common_vendor.t(subField.title),
                    R: common_vendor.o((e) => $options.onArrayNumberInput(field.name, index, subField.key, e), subField.key),
                    S: "2b16f33b-35-" + i0 + "-" + i1 + "-" + i2 + "-" + i3 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                    T: common_vendor.o(($event) => item[subField.key] = $event, subField.key),
                    U: common_vendor.p({
                      placeholder: subField.placeholder || "请输入",
                      disabled: subField.disabled,
                      type: subField.type,
                      size: "mini",
                      clearable: true,
                      modelValue: item[subField.key]
                    })
                  }) : subField.type === "textarea" ? common_vendor.e({
                    W: subField.required
                  }, subField.required ? {} : {}, {
                    X: common_vendor.t(subField.title),
                    Y: "2b16f33b-36-" + i0 + "-" + i1 + "-" + i2 + "-" + i3 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
                    Z: common_vendor.o(($event) => item[subField.key] = $event, subField.key),
                    aa: common_vendor.p({
                      placeholder: subField.placeholder || "请输入",
                      disabled: subField.disabled,
                      type: "text",
                      maxlength: subField.maxLength,
                      clearable: true,
                      modelValue: item[subField.key]
                    })
                  }) : {}, {
                    b: $options.isSubSelectField(subField),
                    i: subField.type === "date" && subField.dateType === "datetime",
                    p: subField.type === "date",
                    x: subField.type === "time" && subField.isRange,
                    I: subField.type === "text",
                    O: subField.type === "number",
                    V: subField.type === "textarea",
                    ab: subField.key
                  });
                }),
                q: index
              });
            }),
            aG: !$data.formData[field.name] || $data.formData[field.name].length === 0
          }, !$data.formData[field.name] || $data.formData[field.name].length === 0 ? {
            aH: "2b16f33b-37-" + i0 + "-" + i1 + "," + ("2b16f33b-21-" + i0 + "-" + i1),
            aI: common_vendor.p({
              text: "暂无数据",
              mode: "list"
            })
          } : {}, {
            aJ: "2b16f33b-21-" + i0 + "-" + i1 + ",2b16f33b-0",
            aK: common_vendor.p({
              label: field.label,
              prop: field.name,
              required: field.required
            })
          }) : {}, {
            i: field.type === "number",
            p: $options.isSelectField(field) && field.multiple,
            x: $options.isSelectField(field),
            H: field.type === "textarea",
            N: field.type === "date",
            U: field.type === "time",
            ab: field.type === "file",
            aq: field.type === "array<object>",
            aL: field.name
          });
        }),
        d: groupIndex
      });
    }),
    b: common_vendor.sr("uForm", "2b16f33b-0"),
    c: common_vendor.p({
      model: $data.formData,
      rules: $data.formRules,
      ["label-position"]: "top",
      ["label-width"]: "150",
      ["label-style"]: {
        fontSize: "28rpx"
      },
      ["error-type"]: ["toast"]
    }),
    d: common_vendor.o($options.handleCancel, "69"),
    e: common_vendor.p({
      shape: "circle"
    }),
    f: !$props.butVisible
  }, !$props.butVisible ? {
    g: common_vendor.o(($event) => $options.handleSave(), "44"),
    h: common_vendor.p({
      type: "primary",
      loading: $data.saveLoadingLocal,
      shape: "circle"
    })
  } : {}, {
    i: $props.butVisible
  }, $props.butVisible ? {
    j: common_vendor.o($options.handleSimulate, "5a"),
    k: common_vendor.p({
      type: "info",
      loading: $data.simulateLoadingLocal,
      shape: "circle"
    })
  } : {}, {
    l: $props.butVisible
  }, $props.butVisible ? {
    m: common_vendor.o(($event) => $options.handleSave("draft"), "f9"),
    n: common_vendor.p({
      type: "primary",
      loading: $data.saveLoadingLocal,
      shape: "circle"
    })
  } : {}, {
    o: $props.butVisible
  }, $props.butVisible ? {
    p: common_vendor.o($options.handleSubmit, "9f"),
    q: common_vendor.p({
      type: "success",
      loading: $data.submitLoadingLocal,
      shape: "circle"
    })
  } : {}, {
    r: common_vendor.o($options.onDateConfirm, "07"),
    s: common_vendor.o(($event) => $data.datePickerShow = $event, "3f"),
    t: common_vendor.p({
      mode: "time",
      params: $data.datePickerParams,
      modelValue: $data.datePickerShow
    }),
    v: common_vendor.o($options.onTimeConfirm, "de"),
    w: common_vendor.o(($event) => $data.timePickerShow = $event, "79"),
    x: common_vendor.p({
      mode: "time",
      params: $data.timePickerParams,
      modelValue: $data.timePickerShow
    }),
    y: common_vendor.t($data.subRemote.currentField && $data.subRemote.currentField.label || "请选择"),
    z: common_vendor.o(($event) => $data.subRemoteSelectVisible = false, "e5"),
    A: common_vendor.p({
      name: "close",
      size: "32",
      color: "#909399"
    }),
    B: $data.subRemote.mode === "single"
  }, $data.subRemote.mode === "single" ? common_vendor.e({
    C: common_vendor.o($options.onSubRemoteSearch, "e6"),
    D: common_vendor.o(($event) => $data.subRemote.keyword = $event, "35"),
    E: common_vendor.p({
      placeholder: "输入关键词搜索",
      ["show-action"]: false,
      modelValue: $data.subRemote.keyword
    }),
    F: common_vendor.f($data.subRemote.options, (item, k0, i0) => {
      return common_vendor.e({
        a: common_vendor.t(item.label),
        b: item.value === $data.subRemote.selectedValue
      }, item.value === $data.subRemote.selectedValue ? {
        c: "2b16f33b-48-" + i0 + ",2b16f33b-45",
        d: common_vendor.p({
          name: "checkmark-circle",
          color: "#2979ff",
          size: "28"
        })
      } : {}, {
        e: item.value,
        f: common_vendor.o(($event) => $options.selectSubRemoteItem(item), item.value)
      });
    }),
    G: $data.subRemote.loading
  }, $data.subRemote.loading ? {
    H: common_vendor.p({
      mode: "circle",
      size: "30"
    })
  } : {}, {
    I: !$data.subRemote.loading && $data.subRemote.options.length === 0
  }, !$data.subRemote.loading && $data.subRemote.options.length === 0 ? {} : {}) : $data.subRemote.mode === "cascader" ? common_vendor.e({
    K: $data.subRemote.loading
  }, $data.subRemote.loading ? {
    L: common_vendor.p({
      mode: "circle",
      size: "30"
    })
  } : {}, {
    M: common_vendor.f($data.subRemote.cascaderData.companies, (company, k0, i0) => {
      return common_vendor.e({
        a: common_vendor.t(company.label),
        b: company.children && company.children.length
      }, company.children && company.children.length ? {
        c: "2b16f33b-51-" + i0 + ",2b16f33b-45",
        d: common_vendor.p({
          name: "arrow-right",
          size: "24",
          color: "#c0c4cc"
        })
      } : {}, {
        e: company.value,
        f: ($data.subRemote.cascaderData.selectedCompany && $data.subRemote.cascaderData.selectedCompany.value) === company.value ? 1 : "",
        g: common_vendor.o(($event) => $options.selectCascaderCompany(company), company.value)
      });
    }),
    N: common_vendor.t($data.subRemote.cascaderData.selectedCompany ? $data.subRemote.cascaderData.selectedCompany.label : "选择部门"),
    O: $data.subRemote.cascaderData.selectedCompany
  }, $data.subRemote.cascaderData.selectedCompany ? {
    P: common_vendor.f($data.subRemote.cascaderData.selectedCompany.children, (dept, k0, i0) => {
      return common_vendor.e({
        a: common_vendor.t(dept.label),
        b: ($data.subRemote.cascaderData.selectedDept && $data.subRemote.cascaderData.selectedDept.value) === dept.value
      }, ($data.subRemote.cascaderData.selectedDept && $data.subRemote.cascaderData.selectedDept.value) === dept.value ? {
        c: "2b16f33b-52-" + i0 + ",2b16f33b-45",
        d: common_vendor.p({
          name: "checkmark-circle",
          size: "28",
          color: "#2979ff"
        })
      } : {}, {
        e: dept.value,
        f: ($data.subRemote.cascaderData.selectedDept && $data.subRemote.cascaderData.selectedDept.value) === dept.value ? 1 : "",
        g: common_vendor.o(($event) => $options.selectCascaderDept(dept), dept.value)
      });
    })
  } : {}) : {}, {
    J: $data.subRemote.mode === "cascader",
    Q: common_vendor.o(($event) => $data.subRemoteSelectVisible = $event, "34"),
    R: common_vendor.p({
      mode: "bottom",
      height: "70%",
      ["border-radius"]: "20",
      modelValue: $data.subRemoteSelectVisible
    }),
    S: common_vendor.o($options.onSubDateConfirm, "e6"),
    T: common_vendor.o(($event) => $data.subDatePickerShow[$data.currentSubDateInfo.fieldName + "_" + $data.currentSubDateInfo.itemIndex + "_" + ($data.currentSubDateInfo.subField ? $data.currentSubDateInfo.subField.key : "")] = $event, "a8"),
    U: common_vendor.p({
      mode: "time",
      params: $data.subDatePickerParams,
      modelValue: $data.subDatePickerShow[$data.currentSubDateInfo.fieldName + "_" + $data.currentSubDateInfo.itemIndex + "_" + ($data.currentSubDateInfo.subField ? $data.currentSubDateInfo.subField.key : "")]
    }),
    V: common_vendor.o($options.onSubDateTimeConfirm, "ce"),
    W: common_vendor.o(($event) => $data.subDateTimePickerShow[$data.currentSubDateTimeInfo.fieldName + "_" + $data.currentSubDateTimeInfo.itemIndex + "_" + ($data.currentSubDateTimeInfo.subField ? $data.currentSubDateTimeInfo.subField.key : "")] = $event, "35"),
    X: common_vendor.p({
      mode: "time",
      params: $data.subDateTimePickerParams,
      modelValue: $data.subDateTimePickerShow[$data.currentSubDateTimeInfo.fieldName + "_" + $data.currentSubDateTimeInfo.itemIndex + "_" + ($data.currentSubDateTimeInfo.subField ? $data.currentSubDateTimeInfo.subField.key : "")]
    }),
    Y: common_vendor.o($options.onSubTimeConfirm, "d5"),
    Z: common_vendor.o(($event) => $data.subTimePickerShow[$data.currentSubTimeInfo.fieldName + "_" + $data.currentSubTimeInfo.itemIndex + "_" + ($data.currentSubTimeInfo.subField ? $data.currentSubTimeInfo.subField.key : "") + "_" + $data.currentSubTimeInfo.range] = $event, "80"),
    aa: common_vendor.p({
      mode: "time",
      params: $data.subTimePickerParams,
      modelValue: $data.subTimePickerShow[$data.currentSubTimeInfo.fieldName + "_" + $data.currentSubTimeInfo.itemIndex + "_" + ($data.currentSubTimeInfo.subField ? $data.currentSubTimeInfo.subField.key : "") + "_" + $data.currentSubTimeInfo.range]
    }),
    ab: common_vendor.o(($event) => $options.onBatchDatePickerShow("start"), "4a"),
    ac: common_vendor.o(($event) => $data.batchStartDate = $event, "4e"),
    ad: common_vendor.p({
      type: "select",
      placeholder: "请选择",
      modelValue: $data.batchStartDate
    }),
    ae: common_vendor.o(($event) => $options.onBatchDatePickerShow("end"), "fb"),
    af: common_vendor.o(($event) => $data.batchEndDate = $event, "5e"),
    ag: common_vendor.p({
      type: "select",
      placeholder: "请选择",
      modelValue: $data.batchEndDate
    }),
    ah: common_vendor.o(($event) => $data.showBatchDatePicker = false, "92"),
    ai: common_vendor.o($options.generateBatchDates, "eb"),
    aj: common_vendor.p({
      type: "primary"
    }),
    ak: common_vendor.o(($event) => $data.showBatchDatePicker = $event, "bf"),
    al: common_vendor.p({
      mode: "bottom",
      ["border-radius"]: "20",
      closeable: true,
      modelValue: $data.showBatchDatePicker
    }),
    am: common_vendor.o($options.onBatchDateConfirm, "07"),
    an: common_vendor.o(($event) => $data.batchPickerShow = $event, "1a"),
    ao: common_vendor.p({
      mode: "time",
      params: $data.batchDatePickerParams,
      modelValue: $data.batchPickerShow
    })
  });
}
const Component = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["render", _sfc_render], ["__scopeId", "data-v-2b16f33b"]]);
wx.createComponent(Component);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/components/dynamic-form-dialog/dynamic-form-dialog.js.map
