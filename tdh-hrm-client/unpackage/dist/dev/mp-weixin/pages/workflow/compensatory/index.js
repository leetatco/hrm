"use strict";
const common_vendor = require("../../../common/vendor.js");
const DynamicFormDialog = () => "../../../components/dynamic-form-dialog/dynamic-form-dialog.js";
const SimulateHandleDialog = () => "../../../components/simulate-handle-dialog/simulate-handle-dialog.js";
const FilePreviewDialog = () => "../../../components/file-preview-dialog/file-preview-dialog.js";
const ApproveHeaderDetail = () => "../../../components/approve-header-detail/approve-header-detail.js";
const _sfc_main = {
  name: "CompensatoryApply",
  components: {
    DynamicFormDialog,
    SimulateHandleDialog,
    FilePreviewDialog,
    ApproveHeaderDetail
  },
  data() {
    return {
      popupStyle: {
        mode: "bottom",
        border_radius: 16,
        height: "90%"
      },
      buttonStyle: {
        primary: {
          height: "64rpx",
          padding: "0 24rpx"
        },
        plain: {
          padding: "0 24rpx",
          border: "1rpx solid #2979ff",
          color: "#2979ff",
          background: "transparent"
        },
        dangerPlain: {
          padding: "0 24rpx",
          border: "1rpx solid #f56c6c",
          color: "#f56c6c",
          background: "transparent"
        },
        infoPlain: {
          padding: "0 24rpx",
          border: "1rpx solid #909399",
          color: "#606266",
          background: "transparent"
        }
      },
      loading: true,
      refreshing: false,
      addLoading: false,
      saveFormLoading: false,
      submitFormLoading: false,
      simulateFormLoading: false,
      formSchema: null,
      formTypeCode: "COMPENSATORY_APPLICATION",
      // ← 调休申请
      formTypeConfigs: {},
      tableData: [],
      totalCount: 0,
      draftCount: 0,
      pendingCount: 0,
      pagination: {
        pageIndex: 1,
        pageSize: 10,
        total: 0
      },
      hasMore: true,
      loadMoreStatus: "loadmore",
      loadText: {
        loadmore: "点击加载更多",
        loading: "正在加载...",
        nomore: "没有更多了"
      },
      statusOptions: [
        {
          value: "",
          label: "全部状态"
        },
        {
          value: "draft",
          label: "草稿"
        },
        {
          value: "pending",
          label: "待处理"
        },
        {
          value: "rejected",
          label: "已驳回"
        },
        {
          value: "withdrawn",
          label: "已撤回"
        },
        {
          value: "approved",
          label: "已通过"
        }
      ],
      queryForm1: {
        formData: {
          form_type_code: "COMPENSATORY_APPLICATION",
          status: ""
        }
      },
      formDialog: {
        show: false,
        title: "",
        data: null
      },
      simulateDialog: {
        show: false,
        data: null
      },
      filePreview: {
        show: false,
        data: {
          url: "",
          name: "",
          type: ""
        }
      },
      detailDialog: {
        show: false,
        currentTasks: [],
        data: null
      },
      deleteDialog: {
        show: false,
        content: "确定删除该调休申请吗？",
        data: null
      },
      processInfo: {
        tasks: [],
        instance: null
      },
      statusHistory: []
    };
  },
  onLoad(options = {}) {
    this.init(options);
  },
  onShow() {
    this.loadListData(true);
  },
  methods: {
    filePreviewClose() {
      this.filePreview.show = false;
    },
    closeFormDialog() {
      this.formDialog.show = false;
    },
    getStatusTagType(status) {
      const map = {
        draft: "info",
        pending: "warning",
        rejected: "error",
        withdrawn: "default",
        approved: "success"
      };
      return map[status] || "default";
    },
    getStatusText(status) {
      const map = {
        draft: "草稿",
        pending: "待处理",
        rejected: "已驳回",
        withdrawn: "已撤回",
        approved: "已通过"
      };
      return map[status] || status;
    },
    formatDate(timestamp, formatStr) {
      if (!timestamp)
        return "-";
      return vk.pubfn.timeFormat(timestamp, formatStr || "yyyy-MM-dd hh:mm:ss");
    },
    toast(title, icon = "none") {
      common_vendor.index.showToast({
        title: title || "操作失败",
        icon
      });
    },
    /* ---------- 初始化 ---------- */
    async init() {
      try {
        this.loading = true;
        await this.loadFormTypes();
        await this.getFormTypeSchema();
        if (!this.formSchema)
          this.useDefaultFormSchema();
        await this.loadListData();
      } catch (e) {
        common_vendor.index.__f__("error", "at pages/workflow/compensatory/index.vue:375", "初始化失败:", e);
        this.useDefaultFormSchema();
      } finally {
        this.loading = false;
      }
    },
    async loadFormTypes() {
      const res = await vk.callFunction({
        url: "admin/bpmn/form-type/sys/getList",
        data: {
          status: "active",
          pageIndex: 1,
          pageSize: -1
        }
      });
      if (res.code === 0 && res.rows) {
        const configs = {};
        res.rows.forEach((ft) => configs[ft.code] = ft);
        this.formTypeConfigs = configs;
      }
    },
    async getFormTypeSchema() {
      const formType = this.formTypeConfigs[this.formTypeCode];
      if (formType == null ? void 0 : formType.form_schema) {
        this.formSchema = JSON.parse(formType.form_schema);
      } else {
        const res = await vk.callFunction({
          url: "admin/bpmn/form-type/sys/getList",
          data: {
            code: this.formTypeCode,
            status: "active"
          }
        });
        if (res.code === 0 && res.rows && res.rows.length > 0) {
          const ft = res.rows[0];
          this.formSchema = ft.form_schema ? JSON.parse(ft.form_schema) : null;
        }
      }
    },
    useDefaultFormSchema() {
      this.formSchema = {
        fields: [
          {
            name: "compensatory_title",
            label: "调休标题",
            type: "text",
            required: true,
            placeholder: "如：系统维护调班",
            defaultValue: ""
          },
          {
            name: "compensatory_date",
            label: "调休日期",
            type: "date",
            dateType: "date",
            valueFormat: "yyyy-MM-dd",
            required: true,
            placeholder: "请选择调休日期"
          },
          {
            name: "leave_balance_id",
            label: "额度记录ID",
            type: "text",
            disabled: true,
            show: false
          },
          {
            name: "leave_type_id",
            label: "假期类型",
            type: "text",
            disabled: true,
            show: false,
            defaultValue: "compensatory"
          },
          {
            name: "leave_type_name",
            label: "假期类型",
            type: "text",
            disabled: true,
            placeholder: "由调休额度自动带入",
            defaultValue: "调休假"
          },
          {
            name: "year",
            label: "额度年度",
            type: "text",
            disabled: true,
            placeholder: "由调休额度自动带入"
          },
          {
            name: "balance_total_minutes",
            label: "年度总额度(分钟)",
            type: "text",
            disabled: true
          },
          {
            name: "balance_used_minutes",
            label: "已用额度(分钟)",
            type: "text",
            disabled: true
          },
          {
            name: "remaining_minutes",
            label: "剩余可调休(分钟)",
            type: "text",
            disabled: true
          },
          {
            name: "deduct_minutes",
            label: "本次调休(分钟)",
            type: "number",
            required: true,
            min: 30,
            step: 30,
            defaultValue: 30,
            maxFromField: "remaining_minutes"
          },
          {
            name: "total_minutes",
            label: "总时数",
            type: "text",
            disabled: true,
            defaultValue: "0"
          },
          {
            name: "remarks",
            label: "备注",
            type: "textarea",
            required: false,
            placeholder: "其他需要说明的事项",
            rows: 4,
            maxLength: 500
          },
          {
            name: "file_attachments",
            label: "相关附件",
            type: "file",
            required: false,
            multiple: true,
            accept: ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.png",
            maxSize: 10,
            maxCount: 10
          }
        ],
        layout: {
          type: "grid",
          columns: 2,
          groups: [
            {
              title: "调休基本信息",
              fields: ["compensatory_title", "compensatory_date"]
            },
            {
              title: "调休额度",
              fields: [
                "leave_type_name",
                "year",
                "balance_total_minutes",
                "balance_used_minutes",
                "remaining_minutes"
              ],
              fullWidth: true
            },
            {
              title: "调休时长",
              fields: ["deduct_minutes", "total_minutes"]
            },
            {
              title: "备注与附件",
              fields: ["remarks", "file_attachments"],
              fullWidth: true
            }
          ]
        }
      };
    },
    /* ---------- 数据加载 ---------- */
    async loadListData(reset = true) {
      if (reset) {
        this.pagination.pageIndex = 1;
        this.hasMore = true;
        this.loadMoreStatus = "loadmore";
      }
      const params = {
        pageIndex: this.pagination.pageIndex,
        pageSize: this.pagination.pageSize,
        ...this.queryForm1.formData
      };
      const res = await vk.callFunction({
        url: "client/bpmn/application-form/sys/getList",
        data: params
      });
      if (res.code === 0) {
        const data = res.rows || [];
        if (reset) {
          this.tableData = data;
        } else {
          this.tableData = [...this.tableData, ...data];
        }
        this.pagination.total = res.total || 0;
        this.countStats();
        this.hasMore = data.length >= this.pagination.pageSize;
        this.loadMoreStatus = this.hasMore ? "loadmore" : "nomore";
      }
      this.loading = false;
      this.refreshing = false;
      common_vendor.index.stopPullDownRefresh();
    },
    countStats() {
      this.totalCount = this.tableData.length;
      this.draftCount = this.tableData.filter((i) => i.status === "draft").length;
      this.pendingCount = this.tableData.filter((i) => i.status === "pending").length;
    },
    onPullDownRefresh() {
      this.refreshing = true;
      this.loadListData(true);
    },
    loadMore() {
      if (!this.hasMore || this.loadMoreStatus === "loading" || this.loading)
        return;
      this.loadMoreStatus = "loading";
      this.pagination.pageIndex++;
      this.loadListData(false);
    },
    /* ---------- 调休额度 ---------- */
    async fetchBalance(params = {}) {
      var _a;
      const res = await vk.callFunction({
        url: "admin/bpmn/application-form/sys/getListToCompensatory",
        data: {
          pageSize: 1e3,
          leave_type_id: "compensatory",
          employee_id: (_a = vk.getVuex("$user.userInfo")) == null ? void 0 : _a.username,
          ...params
        }
      });
      if (res.code !== 0)
        throw new Error(res.msg || "获取调休额度失败");
      const rows = res.rows || [];
      return rows[0] || null;
    },
    buildBalancePatch(balance) {
      return {
        leave_balance_id: balance._id,
        leave_type_id: balance.leave_type_id || "compensatory",
        leave_type_name: balance.leave_type_name || "调休假",
        year: balance.year,
        balance_total_minutes: balance.total_minutes || 0,
        balance_used_minutes: balance.used_minutes || 0,
        remaining_minutes: balance.remaining_minutes || 0
      };
    },
    /* 只校验单个「本次调休分钟」，上限为额度表剩余 */
    validateForm(formData) {
      const fd = formData && formData.form_data ? formData.form_data : {};
      const deduct = parseFloat(fd.deduct_minutes);
      if (!fd.leave_balance_id) {
        return {
          ok: false,
          msg: "未获取到调休额度，请关闭后重新新建"
        };
      }
      if (isNaN(deduct) || deduct <= 0) {
        return {
          ok: false,
          msg: "请输入本次调休时长"
        };
      }
      const remaining = parseFloat(fd.remaining_minutes);
      if (!isNaN(remaining) && deduct > remaining) {
        return {
          ok: false,
          msg: `本次调休超过可用调休时长(${vk.myfn.formatMinutes(remaining)})`
        };
      }
      return {
        ok: true,
        total: deduct
      };
    },
    /* ---------- 筛选 ---------- */
    getStatusTitle() {
      var _a;
      const v = this.queryForm1.formData.status;
      if (!v)
        return "全部状态";
      return ((_a = this.statusOptions.find((o) => o.value === v)) == null ? void 0 : _a.label) || "状态";
    },
    handleStatusChange(status) {
      this.queryForm1.formData.status = status;
      this.loadListData(true);
    },
    /* ---------- 权限 ---------- */
    canEdit(item) {
      var _a;
      const uid = (_a = vk.getVuex("$user.userInfo")) == null ? void 0 : _a.username;
      return item.status === "draft" && item.applicant_id === uid;
    },
    canDelete(item) {
      return this.canEdit(item);
    },
    /* ---------- 操作 ---------- */
    async addBtn() {
      if (!this.formSchema) {
        this.toast("表单配置加载中");
        return;
      }
      this.addLoading = true;
      common_vendor.index.showLoading({
        title: "加载额度...",
        mask: true
      });
      try {
        const balance = await this.fetchBalance({
          year: (/* @__PURE__ */ new Date()).getFullYear()
        });
        if (!balance) {
          this.toast("本年度没有可用的调休额度，请联系 HR 核对");
          return;
        }
        const patch = this.buildBalancePatch(balance);
        const remaining = Number(patch.remaining_minutes) || 0;
        if (remaining < 30) {
          this.toast(`可调休额度仅剩${vk.myfn.formatMinutes(remaining)}，不足最小申请粒度30分钟`);
          return;
        }
        const defaultDeduct = Math.min(30, remaining);
        this.formDialog = {
          show: true,
          title: "新建调休申请",
          data: {
            form_type_code: this.formTypeCode,
            form_data: {
              ...patch,
              deduct_minutes: defaultDeduct,
              total_minutes: defaultDeduct,
              remarks: "",
              file_attachments: []
            }
          }
        };
      } catch (e) {
        common_vendor.index.__f__("error", "at pages/workflow/compensatory/index.vue:717", "获取调休额度失败:", e);
        this.toast(e.message || "获取调休额度失败");
      } finally {
        this.addLoading = false;
        common_vendor.index.hideLoading();
      }
    },
    async handleEdit(item) {
      const formData = {
        ...item
      };
      if (item.form_data) {
        Object.keys(item.form_data).forEach((k) => formData[k] = item.form_data[k]);
      }
      common_vendor.index.showLoading({
        title: "刷新额度...",
        mask: true
      });
      try {
        let balance = null;
        if (formData.leave_balance_id) {
          balance = await this.fetchBalance({
            _id: formData.leave_balance_id
          });
        }
        if (!balance && formData.year) {
          balance = await this.fetchBalance({
            year: formData.year
          });
        }
        if (balance)
          Object.assign(formData, this.buildBalancePatch(balance));
      } catch (e) {
        common_vendor.index.__f__("error", "at pages/workflow/compensatory/index.vue:751", "刷新调休额度失败:", e);
      } finally {
        common_vendor.index.hideLoading();
      }
      this.formDialog = {
        show: true,
        title: "编辑调休申请",
        data: formData
      };
    },
    handleDelete(item) {
      this.deleteDialog.data = item;
      this.deleteDialog.show = true;
    },
    async confirmDelete() {
      var _a;
      const item = this.deleteDialog.data;
      const res = await vk.callFunction({
        url: "admin/bpmn/application-form/sys/delete",
        data: {
          id: item._id
        }
      });
      (((_a = item.form_data) == null ? void 0 : _a.file_attachments) || []).forEach(async (e) => {
        await vk.myfn.deleteFile(e);
      });
      if (res.code === 0) {
        common_vendor.index.showToast({
          title: "删除成功",
          icon: "success"
        });
        this.loadListData(true);
      } else {
        common_vendor.index.showToast({
          title: res.msg || "删除失败",
          icon: "none"
        });
      }
      this.deleteDialog.show = false;
    },
    cancelDelete() {
      this.deleteDialog.show = false;
    },
    /* ---------- 表单提交/试算 ---------- */
    async handleFormSave(formData) {
      var _a, _b;
      formData._id = formData._id || ((_a = this.formDialog.data) == null ? void 0 : _a._id);
      this.saveFormLoading = true;
      try {
        const deduct = parseFloat((_b = formData == null ? void 0 : formData.form_data) == null ? void 0 : _b.deduct_minutes);
        const data = {
          ...formData,
          _id: formData._id,
          form_data: {
            ...formData.form_data,
            total_minutes: isNaN(deduct) ? 0 : deduct
          }
        };
        let url = "admin/bpmn/application-form/sys/add";
        if (formData._id)
          url = "admin/bpmn/application-form/sys/update";
        const res = await vk.callFunction({
          url,
          data
        });
        if (res.code === 0) {
          common_vendor.index.showToast({
            title: "保存成功",
            icon: "success"
          });
          this.formDialog.show = false;
          this.loadListData(true);
        } else {
          common_vendor.index.showToast({
            title: res.msg || "保存失败",
            icon: "none"
          });
        }
      } catch (e) {
        common_vendor.index.showToast({
          title: "保存失败",
          icon: "none"
        });
      } finally {
        this.saveFormLoading = false;
      }
    },
    async handleFormSubmit(formData) {
      var _a, _b;
      formData._id = formData._id || ((_a = this.formDialog.data) == null ? void 0 : _a._id);
      const check = this.validateForm(formData);
      if (!check.ok) {
        this.toast(check.msg);
        return;
      }
      this.submitFormLoading = true;
      try {
        const userInfo = vk.getVuex("$user.userInfo");
        const calculatedValues = {
          total_minutes: check.total,
          compensatory_date: formData.form_data.compensatory_date,
          leave_type_id: formData.form_data.leave_type_id,
          year: formData.form_data.year
        };
        const submitData = {
          ...formData,
          form_data: {
            ...formData.form_data,
            total_minutes: check.total
          },
          calculated_values: calculatedValues,
          userInfo,
          title: ((_b = formData.form_data) == null ? void 0 : _b.compensatory_title) || "调休申请"
        };
        if (formData._id) {
          submitData._id = formData._id;
          submitData.status = "pending";
        }
        const res = await vk.callFunction({
          url: "admin/bpmn/application-form/pub/submit",
          data: submitData
        });
        if (res.code === 0) {
          common_vendor.index.showToast({
            title: "提交成功",
            icon: "success"
          });
          this.formDialog.show = false;
          this.loadListData(true);
        } else {
          common_vendor.index.showToast({
            title: res.msg || "提交失败",
            icon: "none"
          });
        }
      } catch (e) {
        common_vendor.index.showToast({
          title: "提交失败",
          icon: "none"
        });
      } finally {
        this.submitFormLoading = false;
      }
    },
    async handleSimulate(formData) {
      const check = this.validateForm(formData);
      if (!check.ok) {
        this.toast(check.msg);
        return;
      }
      this.simulateFormLoading = true;
      try {
        const userInfo = vk.getVuex("$user.userInfo");
        const calculatedValues = {
          total_minutes: check.total,
          compensatory_date: formData.form_data.compensatory_date,
          leave_type_id: formData.form_data.leave_type_id,
          year: formData.form_data.year
        };
        const simulateData = {
          form_type_code: this.formTypeCode,
          form_data: {
            ...formData.form_data,
            total_minutes: check.total
          },
          calculated_values: calculatedValues,
          process_definition_key: "COMPENSATORY_APPLICATION",
          userInfo
        };
        const res = await vk.callFunction({
          url: "admin/bpmn/process-engine/pub/simulate",
          data: simulateData
        });
        if (res.code === 0) {
          const result = this.normalizeSimulateData(res.data);
          this.showSimulateResult(result);
        } else {
          common_vendor.index.showToast({
            title: res.msg || "试算失败",
            icon: "none"
          });
        }
      } catch (e) {
        common_vendor.index.showToast({
          title: "试算失败",
          icon: "none"
        });
      } finally {
        this.simulateFormLoading = false;
      }
    },
    normalizeSimulateData(rawData) {
      var _a, _b;
      let nodes = rawData.nodes || ((_a = rawData.data) == null ? void 0 : _a.nodes) || ((_b = rawData.process) == null ? void 0 : _b.nodes) || rawData.steps || rawData.tasks;
      if (!Array.isArray(nodes))
        nodes = [];
      const standardNodes = nodes.map((node) => ({
        node_key: node.node_key || node.id || `node_${Math.random()}`,
        node_name: node.node_name || node.name || "未命名节点",
        node_type: node.node_type || node.type || "userTask",
        estimated_assignee: node.estimated_assignee || node.assignee || null,
        assignee_type: node.assignee_type || node.assignType || "user",
        assignee_value: node.assignee_value || node.assignValue || "",
        duration_estimate: node.duration_estimate || node.duration || 0,
        actions: node.actions || node.availableActions || [],
        conditions: node.conditions || [],
        next_node_keys: node.next_node_keys || node.nextNodes || []
      }));
      let estimatedDuration = rawData.estimated_duration || rawData.estimatedDuration;
      if (estimatedDuration && typeof estimatedDuration === "number") {
        estimatedDuration = {
          formatted: `${estimatedDuration} 小时`
        };
      } else if (estimatedDuration && !estimatedDuration.formatted) {
        estimatedDuration = {
          formatted: "未知"
        };
      }
      return {
        nodes: standardNodes,
        process_definition: rawData.process_definition || rawData.processDefinition || null,
        estimated_duration: estimatedDuration,
        total_nodes: standardNodes.length,
        form_type: rawData.form_type || rawData.formType || "未指定",
        ...rawData
      };
    },
    showSimulateResult(result) {
      this.simulateDialog.data = result;
      this.simulateDialog.show = true;
    },
    /* ---------- 详情 ---------- */
    async showDetail(item) {
      this.detailDialog.data = item;
      await this.loadProcessFlow(item);
      await this.loadStatusHistory(item);
      this.detailDialog.show = true;
    },
    async loadProcessFlow(item) {
      var _a;
      try {
        const userInfo = vk.getVuex("$user.userInfo");
        const taskRes = await vk.callFunction({
          url: "admin/bpmn/task/pub/getProcessFlow",
          data: {
            formData: {
              application_id: item._id
            },
            userInfo,
            orderBy: "sequence asc"
          }
        });
        if (taskRes.code === 0)
          this.processInfo.tasks = taskRes.rows || [];
        if (item.process_instance_id) {
          const instanceRes = await vk.callFunction({
            url: "admin/bpmn/instance/sys/getList",
            data: {
              formData: {
                _id: item.process_instance_id
              }
            }
          });
          if (instanceRes.code === 0 && ((_a = instanceRes.rows) == null ? void 0 : _a.length) > 0)
            this.processInfo.instance = instanceRes.rows[0];
        }
      } catch (e) {
      }
    },
    async loadStatusHistory(item) {
      try {
        this.statusHistory = [{
          action: "create",
          operation_time: item._add_time,
          operator_name: item.applicant_name,
          comment: "创建调休申请",
          task_name: "申请创建"
        }];
        const historyRes = await vk.callFunction({
          url: "admin/bpmn/task-history/sys/getList",
          data: {
            formData: {
              application_id: item._id,
              action: "create"
            },
            orderBy: "operation_time asc"
          }
        });
        if (historyRes.code === 0 && historyRes.rows) {
          historyRes.rows.forEach((h) => {
            this.statusHistory.push({
              action: h.action,
              operation_time: h.operation_time,
              operator_name: h.operator_name,
              comment: h.comment,
              task_name: this.getTaskNameFromHistory(h)
            });
          });
        }
        this.statusHistory.sort((a, b) => a.operation_time - b.operation_time);
      } catch (e) {
      }
    },
    getTaskNameFromHistory(history) {
      var _a;
      if ((_a = history.task_data) == null ? void 0 : _a.node_info)
        return history.task_data.node_info.node_name;
      if (history.task_snapshot)
        return history.task_snapshot.task_name;
      return "任务处理";
    },
    /* ---------- 文件 ---------- */
    previewFile(file) {
      if (!(file == null ? void 0 : file.url)) {
        common_vendor.index.showToast({
          title: "文件地址无效",
          icon: "none"
        });
        return;
      }
      this.filePreview.data = {
        url: file.url,
        name: file.name || "未命名文件",
        type: this.getFileType(file)
      };
      this.filePreview.show = true;
    },
    downloadFile(file) {
      if (!(file == null ? void 0 : file.url)) {
        common_vendor.index.showToast({
          title: "文件地址无效",
          icon: "none"
        });
        return;
      }
      common_vendor.index.downloadFile({
        url: file.url,
        success: (res) => {
          if (res.statusCode === 200) {
            common_vendor.index.saveFile({
              tempFilePath: res.tempFilePath,
              success: () => common_vendor.index.showToast({
                title: "下载成功",
                icon: "success"
              }),
              fail: () => common_vendor.index.showToast({
                title: "保存失败",
                icon: "none"
              })
            });
          } else {
            common_vendor.index.showToast({
              title: "下载失败",
              icon: "none"
            });
          }
        },
        fail: () => common_vendor.index.showToast({
          title: "下载失败",
          icon: "none"
        })
      });
    },
    getFileType(file) {
      if (!file)
        return "unknown";
      const name = file.name || "";
      const type = file.type || "";
      if (type.includes("pdf") || /\.pdf$/i.test(name))
        return "pdf";
      if (type.includes("image") || /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(name))
        return "image";
      if (type.includes("text") || /\.(txt|md)$/i.test(name))
        return "text";
      return "other";
    }
  }
};
if (!Array) {
  const _easycom_u_dropdown_item2 = common_vendor.resolveComponent("u-dropdown-item");
  const _easycom_u_dropdown2 = common_vendor.resolveComponent("u-dropdown");
  const _easycom_u_icon2 = common_vendor.resolveComponent("u-icon");
  const _easycom_u_button2 = common_vendor.resolveComponent("u-button");
  const _easycom_u_tag2 = common_vendor.resolveComponent("u-tag");
  const _easycom_u_empty2 = common_vendor.resolveComponent("u-empty");
  const _easycom_u_loadmore2 = common_vendor.resolveComponent("u-loadmore");
  const _easycom_u_loading2 = common_vendor.resolveComponent("u-loading");
  const _easycom_dynamic_form_dialog2 = common_vendor.resolveComponent("dynamic-form-dialog");
  const _easycom_u_popup2 = common_vendor.resolveComponent("u-popup");
  const _easycom_simulate_handle_dialog2 = common_vendor.resolveComponent("simulate-handle-dialog");
  const _easycom_approve_header_detail2 = common_vendor.resolveComponent("approve-header-detail");
  const _easycom_u_modal2 = common_vendor.resolveComponent("u-modal");
  const _easycom_file_preview_dialog2 = common_vendor.resolveComponent("file-preview-dialog");
  (_easycom_u_dropdown_item2 + _easycom_u_dropdown2 + _easycom_u_icon2 + _easycom_u_button2 + _easycom_u_tag2 + _easycom_u_empty2 + _easycom_u_loadmore2 + _easycom_u_loading2 + _easycom_dynamic_form_dialog2 + _easycom_u_popup2 + _easycom_simulate_handle_dialog2 + _easycom_approve_header_detail2 + _easycom_u_modal2 + _easycom_file_preview_dialog2)();
}
const _easycom_u_dropdown_item = () => "../../../uni_modules/vk-uview-ui/components/u-dropdown-item/u-dropdown-item.js";
const _easycom_u_dropdown = () => "../../../uni_modules/vk-uview-ui/components/u-dropdown/u-dropdown.js";
const _easycom_u_icon = () => "../../../uni_modules/vk-uview-ui/components/u-icon/u-icon.js";
const _easycom_u_button = () => "../../../uni_modules/vk-uview-ui/components/u-button/u-button.js";
const _easycom_u_tag = () => "../../../uni_modules/vk-uview-ui/components/u-tag/u-tag.js";
const _easycom_u_empty = () => "../../../uni_modules/vk-uview-ui/components/u-empty/u-empty.js";
const _easycom_u_loadmore = () => "../../../uni_modules/vk-uview-ui/components/u-loadmore/u-loadmore.js";
const _easycom_u_loading = () => "../../../uni_modules/vk-uview-ui/components/u-loading/u-loading.js";
const _easycom_dynamic_form_dialog = () => "../../../components/dynamic-form-dialog/dynamic-form-dialog.js";
const _easycom_u_popup = () => "../../../uni_modules/vk-uview-ui/components/u-popup/u-popup.js";
const _easycom_simulate_handle_dialog = () => "../../../components/simulate-handle-dialog/simulate-handle-dialog.js";
const _easycom_approve_header_detail = () => "../../../components/approve-header-detail/approve-header-detail.js";
const _easycom_u_modal = () => "../../../uni_modules/vk-uview-ui/components/u-modal/u-modal.js";
const _easycom_file_preview_dialog = () => "../../../components/file-preview-dialog/file-preview-dialog.js";
if (!Math) {
  (_easycom_u_dropdown_item + _easycom_u_dropdown + _easycom_u_icon + _easycom_u_button + _easycom_u_tag + _easycom_u_empty + _easycom_u_loadmore + _easycom_u_loading + _easycom_dynamic_form_dialog + _easycom_u_popup + _easycom_simulate_handle_dialog + _easycom_approve_header_detail + _easycom_u_modal + _easycom_file_preview_dialog)();
}
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return common_vendor.e({
    a: common_vendor.o($options.handleStatusChange, "19"),
    b: common_vendor.o(($event) => $data.queryForm1.formData.status = $event, "24"),
    c: common_vendor.p({
      title: $options.getStatusTitle(),
      options: $data.statusOptions,
      modelValue: $data.queryForm1.formData.status
    }),
    d: common_vendor.sr("statusFilter", "bab2b5fa-0"),
    e: common_vendor.p({
      ["active-color"]: "#2979ff"
    }),
    f: common_vendor.p({
      name: "plus",
      size: "20",
      color: "#fff"
    }),
    g: common_vendor.o($options.addBtn, "4e"),
    h: common_vendor.p({
      type: "primary",
      shape: "circle",
      size: "medium",
      plain: false,
      ["custom-style"]: $data.buttonStyle.primary,
      loading: $data.addLoading
    }),
    i: common_vendor.t($data.totalCount),
    j: common_vendor.o(($event) => $options.handleStatusChange(""), "e9"),
    k: common_vendor.t($data.draftCount),
    l: common_vendor.o(($event) => $options.handleStatusChange("draft"), "13"),
    m: common_vendor.t($data.pendingCount),
    n: common_vendor.o(($event) => $options.handleStatusChange("pending"), "8b"),
    o: $data.loading && !$data.formSchema
  }, $data.loading && !$data.formSchema ? {
    p: common_vendor.f(3, (i, k0, i0) => {
      return {
        a: i
      };
    })
  } : common_vendor.e({
    q: common_vendor.f($data.tableData, (item, index, i0) => {
      var _a, _b, _c, _d;
      return common_vendor.e({
        a: "bab2b5fa-4-" + i0,
        b: common_vendor.t(((_a = item.form_data) == null ? void 0 : _a.compensatory_title) || "未命名调休"),
        c: common_vendor.t($options.getStatusText(item.status)),
        d: "bab2b5fa-5-" + i0,
        e: common_vendor.p({
          type: $options.getStatusTagType(item.status),
          size: "mini",
          border: false
        }),
        f: common_vendor.t(((_b = item.form_data) == null ? void 0 : _b.compensatory_date) || "未指定"),
        g: common_vendor.t(((_c = item.form_data) == null ? void 0 : _c.leave_type_name) || "调休假"),
        h: common_vendor.t(_ctx.vk.myfn.formatMinutes(((_d = item.form_data) == null ? void 0 : _d.total_minutes) || "0")),
        i: common_vendor.t($options.formatDate(item._add_time, "yyyy-MM-dd")),
        j: $options.canEdit(item)
      }, $options.canEdit(item) ? {
        k: common_vendor.o(($event) => $options.handleEdit(item), index),
        l: "bab2b5fa-6-" + i0,
        m: common_vendor.p({
          type: "primary",
          size: "medium",
          plain: true,
          ["custom-style"]: $data.buttonStyle.plain
        })
      } : {}, {
        n: $options.canDelete(item)
      }, $options.canDelete(item) ? {
        o: common_vendor.o(($event) => $options.handleDelete(item), index),
        p: "bab2b5fa-7-" + i0,
        q: common_vendor.p({
          type: "error",
          size: "medium",
          plain: true,
          ["custom-style"]: $data.buttonStyle.dangerPlain
        })
      } : {}, {
        r: common_vendor.o(($event) => $options.showDetail(item), index),
        s: "bab2b5fa-8-" + i0,
        t: index
      });
    }),
    r: common_vendor.p({
      name: "calendar",
      size: "32",
      color: "#2979ff"
    }),
    s: common_vendor.p({
      type: "info",
      size: "medium",
      plain: true,
      ["custom-style"]: $data.buttonStyle.infoPlain
    }),
    t: !$data.loading && $data.tableData.length === 0
  }, !$data.loading && $data.tableData.length === 0 ? {
    v: common_vendor.o($options.addBtn, "46"),
    w: common_vendor.p({
      type: "primary",
      shape: "circle",
      customStyle: $data.buttonStyle.primary
    }),
    x: common_vendor.p({
      mode: "data",
      icon: "/static/empty.png",
      text: "暂无调休申请记录"
    })
  } : {}, {
    y: $data.hasMore && $data.tableData.length > 0
  }, $data.hasMore && $data.tableData.length > 0 ? {
    z: common_vendor.p({
      status: $data.loadMoreStatus,
      ["load-text"]: $data.loadText
    })
  } : {}, {
    A: $data.refreshing,
    B: common_vendor.o((...args) => $options.onPullDownRefresh && $options.onPullDownRefresh(...args), "13"),
    C: common_vendor.o((...args) => $options.loadMore && $options.loadMore(...args), "15")
  }), {
    D: common_vendor.t($data.formDialog.title),
    E: !$data.formSchema
  }, !$data.formSchema ? {
    F: common_vendor.p({
      mode: "circle",
      size: "36",
      color: "#2979ff"
    })
  } : {
    G: common_vendor.o($options.handleFormSave, "dc"),
    H: common_vendor.o($options.handleFormSubmit, "6a"),
    I: common_vendor.o($options.handleSimulate, "6a"),
    J: common_vendor.o($options.previewFile, "4f"),
    K: common_vendor.o($options.closeFormDialog, "f0"),
    L: common_vendor.o($options.downloadFile, "4e"),
    M: common_vendor.p({
      ["form-schema"]: $data.formSchema,
      ["form-type-code"]: $data.formTypeCode,
      value: $data.formDialog.show,
      ["initial-data"]: $data.formDialog.data,
      butVisible: true,
      saveLoading: $data.saveFormLoading,
      submitLoading: $data.submitFormLoading,
      simulateLoading: $data.simulateFormLoading
    })
  }, {
    N: common_vendor.o(($event) => $data.formDialog.show = $event, "09"),
    O: common_vendor.p({
      mode: $data.popupStyle.mode,
      closeable: true,
      ["border-radius"]: $data.popupStyle.border_radius,
      height: $data.popupStyle.height,
      modelValue: $data.formDialog.show
    }),
    P: common_vendor.p({
      ["simulate-data"]: $data.simulateDialog.data
    }),
    Q: common_vendor.o(($event) => $data.simulateDialog.show = $event, "a9"),
    R: common_vendor.p({
      mode: $data.popupStyle.mode,
      closeable: true,
      ["border-radius"]: $data.popupStyle.border_radius,
      height: $data.popupStyle.height,
      modelValue: $data.simulateDialog.show
    }),
    S: !$data.formSchema
  }, !$data.formSchema ? {
    T: common_vendor.p({
      mode: "circle",
      size: "36",
      color: "#2979ff"
    })
  } : {
    U: common_vendor.o($options.previewFile, "dd"),
    V: common_vendor.o($options.downloadFile, "9a"),
    W: common_vendor.p({
      ["detail-data"]: $data.detailDialog.data,
      ["form-schema"]: $data.formSchema,
      ["process-info"]: $data.processInfo,
      ["status-history"]: $data.statusHistory,
      ["current-tasks"]: $data.detailDialog.currentTasks,
      ["show-basic-info"]: true,
      ["show-return-info"]: false,
      ["show-approval-flow"]: true,
      ["show-current-task"]: true,
      ["show-handle-form"]: false,
      ["form-type-configs"]: $data.formTypeConfigs
    })
  }, {
    X: common_vendor.o(($event) => $data.detailDialog.show = $event, "d9"),
    Y: common_vendor.p({
      mode: $data.popupStyle.mode,
      closeable: true,
      ["border-radius"]: $data.popupStyle.border_radius,
      height: $data.popupStyle.height,
      modelValue: $data.detailDialog.show
    }),
    Z: common_vendor.o($options.confirmDelete, "d7"),
    aa: common_vendor.o($options.cancelDelete, "c2"),
    ab: common_vendor.o(($event) => $data.deleteDialog.show = $event, "fd"),
    ac: common_vendor.p({
      ["show-cancel-button"]: true,
      ["show-confirm-button"]: true,
      ["async-close"]: true,
      content: $data.deleteDialog.content,
      modelValue: $data.deleteDialog.show
    }),
    ad: common_vendor.o($options.filePreviewClose, "07"),
    ae: common_vendor.o($options.downloadFile, "2f"),
    af: common_vendor.p({
      value: $data.filePreview.show,
      ["file-data"]: $data.filePreview.data
    })
  });
}
const MiniProgramPage = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["render", _sfc_render], ["__scopeId", "data-v-bab2b5fa"]]);
wx.createPage(MiniProgramPage);
//# sourceMappingURL=../../../../.sourcemap/mp-weixin/pages/workflow/compensatory/index.js.map
