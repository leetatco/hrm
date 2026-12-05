"use strict";
const common_vendor = require("../../common/vendor.js");
if (!Array) {
  const _easycom_u_icon2 = common_vendor.resolveComponent("u-icon");
  const _easycom_u_search2 = common_vendor.resolveComponent("u-search");
  const _component_u_loading_icon = common_vendor.resolveComponent("u-loading-icon");
  const _easycom_u_empty2 = common_vendor.resolveComponent("u-empty");
  const _easycom_u_button2 = common_vendor.resolveComponent("u-button");
  (_easycom_u_icon2 + _easycom_u_search2 + _component_u_loading_icon + _easycom_u_empty2 + _easycom_u_button2)();
}
const _easycom_u_icon = () => "../../uni_modules/vk-uview-ui/components/u-icon/u-icon.js";
const _easycom_u_search = () => "../../uni_modules/vk-uview-ui/components/u-search/u-search.js";
const _easycom_u_empty = () => "../../uni_modules/vk-uview-ui/components/u-empty/u-empty.js";
const _easycom_u_button = () => "../../uni_modules/vk-uview-ui/components/u-button/u-button.js";
if (!Math) {
  (_easycom_u_icon + _easycom_u_search + _easycom_u_empty + _easycom_u_button)();
}
const _sfc_main = {
  __name: "select-employees",
  props: {
    modelValue: {
      type: [Array, String],
      default: () => []
    },
    namesValue: {
      type: String,
      default: ""
    },
    placeholder: {
      type: String,
      default: "请选择人员"
    },
    disabled: {
      type: Boolean,
      default: false
    }
  },
  emits: ["update:modelValue", "update:namesValue", "change"],
  setup(__props, { emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const showPopup = common_vendor.ref(false);
    const keyword = common_vendor.ref("");
    const loading = common_vendor.ref(false);
    const employeeList = common_vendor.ref([]);
    const selectedList = common_vendor.ref([]);
    const displayText = common_vendor.ref("");
    common_vendor.watch(() => props.namesValue, (val) => {
      displayText.value = val;
    }, { immediate: true });
    common_vendor.watch(showPopup, (val) => {
      if (val) {
        keyword.value = "";
        fetchEmployees();
      }
    });
    const getSafeIds = () => {
      if (Array.isArray(props.modelValue))
        return props.modelValue;
      if (typeof props.modelValue === "string" && props.modelValue) {
        return props.modelValue.split(",").filter(Boolean);
      }
      return [];
    };
    const openPopup = () => {
      if (props.disabled)
        return;
      showPopup.value = true;
      const safeIds = getSafeIds();
      selectedList.value = safeIds.map((id) => ({ employee_id: id, employee_name: "" }));
    };
    const closePopup = () => {
      showPopup.value = false;
    };
    let searchTimer = null;
    const onSearch = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        fetchEmployees();
      }, 500);
    };
    const fetchEmployees = async () => {
      loading.value = true;
      try {
        const res = await common_vendor.index.vk.callFunction({
          url: "admin/hrm/employees/sys/getList",
          data: {
            pageIndex: 1,
            pageSize: 100,
            columns: [
              { key: "employee_id", title: "员工工号", type: "text", mode: "%%" },
              { key: "employee_name", title: "员工姓名", type: "text", mode: "%%" },
              { key: "status", title: "用户状态", type: "number", mode: "=" }
            ],
            formData: {
              status: 1,
              employee_id: keyword.value || void 0,
              employee_name: keyword.value || void 0
            }
          }
        });
        if (res.code === 0) {
          employeeList.value = res.rows || [];
          selectedList.value.forEach((sel) => {
            if (!sel.employee_name) {
              const found = employeeList.value.find((e) => e.employee_id === sel.employee_id);
              if (found)
                sel.employee_name = found.employee_name;
            }
          });
        }
      } catch (e) {
        common_vendor.index.__f__("error", "at components/select-employees/select-employees.vue:192", "获取员工列表失败", e);
      } finally {
        loading.value = false;
      }
    };
    const toggleSelect = (emp) => {
      const index = selectedList.value.findIndex((item) => item.employee_id === emp.employee_id);
      if (index > -1) {
        selectedList.value.splice(index, 1);
      } else {
        selectedList.value.push({
          employee_id: emp.employee_id,
          employee_name: emp.employee_name
        });
      }
    };
    const clearAll = () => {
      selectedList.value = [];
    };
    const confirm = () => {
      const ids = selectedList.value.map((item) => item.employee_id);
      const names = selectedList.value.map((item) => item.employee_name).join("、");
      displayText.value = names;
      emit("update:modelValue", ids);
      emit("update:namesValue", names);
      emit("change", { ids, names, list: selectedList.value });
      closePopup();
    };
    const filteredEmployeeList = common_vendor.computed(() => {
      return employeeList.value.filter(
        (emp) => !selectedList.value.some((sel) => sel.employee_id === emp.employee_id)
      );
    });
    const filteredSelectedList = common_vendor.computed(() => {
      if (!keyword.value)
        return selectedList.value;
      return selectedList.value.filter(
        (sel) => sel.employee_name.includes(keyword.value) || sel.employee_id.includes(keyword.value)
      );
    });
    return (_ctx, _cache) => {
      return common_vendor.e({
        a: common_vendor.t(displayText.value || __props.placeholder),
        b: !displayText.value ? 1 : "",
        c: common_vendor.p({
          name: "arrow-right",
          color: "#c0c4cc",
          size: "28"
        }),
        d: common_vendor.o(openPopup, "e6"),
        e: showPopup.value
      }, showPopup.value ? common_vendor.e({
        f: common_vendor.o(closePopup, "a4"),
        g: common_vendor.p({
          name: "close",
          size: "32",
          color: "#909399"
        }),
        h: common_vendor.o(onSearch, "ca"),
        i: common_vendor.o(onSearch, "16"),
        j: common_vendor.o(($event) => keyword.value = $event, "d7"),
        k: common_vendor.p({
          placeholder: "搜索姓名或工号",
          ["show-action"]: false,
          shape: "round",
          modelValue: keyword.value
        }),
        l: loading.value
      }, loading.value ? {
        m: common_vendor.p({
          text: "加载中..."
        })
      } : common_vendor.e({
        n: common_vendor.f(filteredEmployeeList.value, (emp, k0, i0) => {
          return {
            a: common_vendor.t(emp.employee_name),
            b: "65e9f854-4-" + i0,
            c: emp.employee_id,
            d: common_vendor.o(($event) => toggleSelect(emp), emp.employee_id)
          };
        }),
        o: common_vendor.p({
          name: "plus-circle",
          color: "#2979ff",
          size: "36"
        }),
        p: filteredEmployeeList.value.length === 0
      }, filteredEmployeeList.value.length === 0 ? {
        q: common_vendor.p({
          mode: "search",
          text: "无数据",
          marginTop: "30"
        })
      } : {}), {
        r: common_vendor.t(selectedList.value.length),
        s: selectedList.value.length > 0
      }, selectedList.value.length > 0 ? {
        t: common_vendor.o(clearAll, "c7")
      } : {}, {
        v: common_vendor.f(filteredSelectedList.value, (emp, k0, i0) => {
          return {
            a: common_vendor.t(emp.employee_name),
            b: "65e9f854-6-" + i0,
            c: "selected_" + emp.employee_id,
            d: common_vendor.o(($event) => toggleSelect(emp), "selected_" + emp.employee_id)
          };
        }),
        w: common_vendor.p({
          name: "minus-circle",
          color: "#fa3534",
          size: "36"
        }),
        x: filteredSelectedList.value.length === 0
      }, filteredSelectedList.value.length === 0 ? {
        y: common_vendor.p({
          mode: "data",
          text: "未选择",
          marginTop: "30"
        })
      } : {}, {
        z: common_vendor.o(confirm, "0e"),
        A: common_vendor.p({
          type: "primary",
          shape: "circle",
          size: "normal",
          customStyle: "width: 100%; height: 80rpx; font-size: 32rpx;"
        }),
        B: common_vendor.o(() => {
        }, "98"),
        C: common_vendor.o(() => {
        }, "d3"),
        D: common_vendor.o(closePopup, "c0")
      }) : {});
    };
  }
};
const Component = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["__scopeId", "data-v-65e9f854"]]);
wx.createComponent(Component);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/components/select-employees/select-employees.js.map
