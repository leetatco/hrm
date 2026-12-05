"use strict";
const common_vendor = require("../../common/vendor.js");
if (!Array) {
  const _easycom_u_icon2 = common_vendor.resolveComponent("u-icon");
  const _easycom_u_search2 = common_vendor.resolveComponent("u-search");
  const _component_u_loading_icon = common_vendor.resolveComponent("u-loading-icon");
  const _easycom_u_empty2 = common_vendor.resolveComponent("u-empty");
  (_easycom_u_icon2 + _easycom_u_search2 + _component_u_loading_icon + _easycom_u_empty2)();
}
const _easycom_u_icon = () => "../../uni_modules/vk-uview-ui/components/u-icon/u-icon.js";
const _easycom_u_search = () => "../../uni_modules/vk-uview-ui/components/u-search/u-search.js";
const _easycom_u_empty = () => "../../uni_modules/vk-uview-ui/components/u-empty/u-empty.js";
if (!Math) {
  (_easycom_u_icon + _easycom_u_search + _easycom_u_empty)();
}
const _sfc_main = {
  __name: "select-single",
  props: {
    // 绑定的值 (单选是 String 或 Number)
    modelValue: {
      type: [String, Number],
      default: ""
    },
    // 绑定的显示文本
    namesValue: {
      type: String,
      default: ""
    },
    // 直接接收整个字段 JSON 配置
    field: {
      type: Object,
      default: () => ({})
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
    const list = common_vendor.ref([]);
    const displayText = common_vendor.ref("");
    const idKey = common_vendor.computed(() => {
      var _a, _b;
      const col = (_a = props.field.columns) == null ? void 0 : _a.find((c) => c.idKey);
      return col ? col.key : ((_b = props.field.props) == null ? void 0 : _b.value) || "value";
    });
    const nameKey = common_vendor.computed(() => {
      var _a, _b;
      const col = (_a = props.field.columns) == null ? void 0 : _a.find((c) => c.nameKey);
      return col ? col.key : ((_b = props.field.props) == null ? void 0 : _b.label) || "label";
    });
    const getVal = (item) => item[idKey.value];
    const getLabel = (item) => item[nameKey.value];
    common_vendor.watch(() => props.namesValue, (val) => {
      displayText.value = val;
    }, { immediate: true });
    common_vendor.watch(showPopup, (val) => {
      if (val) {
        keyword.value = "";
        fetchData();
      }
    });
    const openPopup = () => {
      if (props.disabled)
        return;
      showPopup.value = true;
    };
    const closePopup = () => {
      showPopup.value = false;
    };
    let searchTimer = null;
    const onSearch = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        fetchData();
      }, 500);
    };
    const fetchData = async () => {
      var _a, _b, _c, _d;
      if (props.field.options && Array.isArray(props.field.options)) {
        list.value = props.field.options;
        return;
      }
      if (!props.field.action)
        return;
      loading.value = true;
      try {
        const res = await common_vendor.index.vk.callFunction({
          url: props.field.action,
          data: {
            pageIndex: 1,
            pageSize: 100,
            columns: props.field.queryColumns || props.field.columns || [],
            formData: {
              ...props.field.actionData || {},
              // 将搜索词同时赋给所有支持模糊搜索的字段
              [(_b = (_a = props.field.queryColumns) == null ? void 0 : _a[0]) == null ? void 0 : _b.key]: keyword.value || void 0,
              [(_d = (_c = props.field.queryColumns) == null ? void 0 : _c[1]) == null ? void 0 : _d.key]: keyword.value || void 0
            }
          }
        });
        if (res.code === 0) {
          list.value = res.rows || [];
          if (!displayText.value && props.modelValue) {
            const found = list.value.find((e) => getVal(e) === props.modelValue);
            if (found)
              displayText.value = getLabel(found);
          }
        }
      } catch (e) {
        common_vendor.index.__f__("error", "at components/select-single/select-single.vue:172", e);
      } finally {
        loading.value = false;
      }
    };
    const selectItem = (item) => {
      const val = getVal(item);
      const label = getLabel(item);
      displayText.value = label;
      emit("update:modelValue", val);
      emit("update:namesValue", label);
      emit("change", { value: val, label, item });
      closePopup();
    };
    return (_ctx, _cache) => {
      return common_vendor.e({
        a: common_vendor.t(displayText.value || _ctx.placeholder),
        b: !displayText.value ? 1 : "",
        c: common_vendor.p({
          name: "arrow-right",
          color: "#c0c4cc",
          size: "28"
        }),
        d: common_vendor.o(openPopup, "23"),
        e: showPopup.value
      }, showPopup.value ? common_vendor.e({
        f: common_vendor.t(__props.field.label || "请选择"),
        g: common_vendor.o(closePopup, "c1"),
        h: common_vendor.p({
          name: "close",
          size: "32",
          color: "#909399"
        }),
        i: __props.field.action
      }, __props.field.action ? {
        j: common_vendor.o(onSearch, "83"),
        k: common_vendor.o(onSearch, "e0"),
        l: common_vendor.o(($event) => keyword.value = $event, "b6"),
        m: common_vendor.p({
          placeholder: "搜索关键字",
          ["show-action"]: false,
          shape: "round",
          modelValue: keyword.value
        })
      } : {}, {
        n: loading.value
      }, loading.value ? {
        o: common_vendor.p({
          text: "加载中..."
        })
      } : common_vendor.e({
        p: common_vendor.f(list.value, (item, k0, i0) => {
          return common_vendor.e({
            a: common_vendor.t(getLabel(item)),
            b: getVal(item) !== getLabel(item)
          }, getVal(item) !== getLabel(item) ? {
            c: common_vendor.t(getVal(item))
          } : {}, {
            d: getVal(item) === __props.modelValue
          }, getVal(item) === __props.modelValue ? {
            e: "cbada088-4-" + i0,
            f: common_vendor.p({
              name: "checkmark-circle-fill",
              color: "#2979ff",
              size: "40"
            })
          } : {}, {
            g: getVal(item),
            h: getVal(item) === __props.modelValue ? 1 : "",
            i: common_vendor.o(($event) => selectItem(item), getVal(item))
          });
        }),
        q: list.value.length === 0
      }, list.value.length === 0 ? {
        r: common_vendor.p({
          mode: "search",
          text: "无数据",
          marginTop: "30"
        })
      } : {}), {
        s: common_vendor.o(() => {
        }, "2e"),
        t: common_vendor.o(() => {
        }, "3f"),
        v: common_vendor.o(closePopup, "0d")
      }) : {});
    };
  }
};
const Component = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["__scopeId", "data-v-cbada088"]]);
wx.createComponent(Component);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/components/select-single/select-single.js.map
