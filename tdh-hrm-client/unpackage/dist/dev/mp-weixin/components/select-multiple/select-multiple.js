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
  __name: "select-multiple",
  props: {
    // 绑定的 id 数组
    modelValue: {
      type: [Array, String],
      default: () => []
    },
    // 绑定的文本名字（用于显示）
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
    const selectedList = common_vendor.ref([]);
    const displayText = common_vendor.ref("");
    const idKey = common_vendor.computed(() => {
      var _a, _b;
      const col = (_a = props.field.columns) == null ? void 0 : _a.find((c) => c.idKey);
      return col ? col.key : ((_b = props.field.props) == null ? void 0 : _b.value) || "_id";
    });
    const nameKey = common_vendor.computed(() => {
      var _a, _b;
      const col = (_a = props.field.columns) == null ? void 0 : _a.find((c) => c.nameKey);
      return col ? col.key : ((_b = props.field.props) == null ? void 0 : _b.label) || "name";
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
      selectedList.value = safeIds.map((id) => ({ [idKey.value]: id, [nameKey.value]: "" }));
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
          selectedList.value.forEach((sel) => {
            if (!sel[nameKey.value]) {
              const found = list.value.find((e) => getVal(e) === sel[idKey.value]);
              if (found)
                sel[nameKey.value] = getLabel(found);
            }
          });
        }
      } catch (e) {
        common_vendor.index.__f__("error", "at components/select-multiple/select-multiple.vue:206", e);
      } finally {
        loading.value = false;
      }
    };
    const toggleSelect = (item) => {
      const val = getVal(item);
      const index = selectedList.value.findIndex((i) => getVal(i) === val);
      if (index > -1) {
        selectedList.value.splice(index, 1);
      } else {
        selectedList.value.push({ ...item });
      }
    };
    const clearAll = () => {
      selectedList.value = [];
    };
    const confirm = () => {
      const ids = selectedList.value.map((item) => getVal(item));
      const names = selectedList.value.map((item) => getLabel(item)).join("、");
      displayText.value = names;
      emit("update:modelValue", ids);
      emit("update:namesValue", names);
      emit("change", { ids, names });
      closePopup();
    };
    const filteredList = common_vendor.computed(() => {
      return list.value.filter(
        (item) => !selectedList.value.some((sel) => getVal(sel) === getVal(item))
      );
    });
    const filteredSelectedList = common_vendor.computed(() => {
      if (!keyword.value)
        return selectedList.value;
      return selectedList.value.filter(
        (item) => String(getLabel(item)).includes(keyword.value) || String(getVal(item)).includes(keyword.value)
      );
    });
    return (_ctx, _cache) => {
      return common_vendor.e({
        a: common_vendor.t(displayText.value || _ctx.placeholder),
        b: !displayText.value ? 1 : "",
        c: common_vendor.p({
          name: "arrow-right",
          color: "#c0c4cc",
          size: "28"
        }),
        d: common_vendor.o(openPopup, "19"),
        e: showPopup.value
      }, showPopup.value ? common_vendor.e({
        f: common_vendor.t(__props.field.label || "选择数据"),
        g: common_vendor.o(closePopup, "da"),
        h: common_vendor.p({
          name: "close",
          size: "32",
          color: "#909399"
        }),
        i: common_vendor.o(onSearch, "55"),
        j: common_vendor.o(onSearch, "45"),
        k: common_vendor.o(($event) => keyword.value = $event, "7e"),
        l: common_vendor.p({
          placeholder: "搜索关键字",
          ["show-action"]: false,
          shape: "round",
          modelValue: keyword.value
        }),
        m: loading.value
      }, loading.value ? {
        n: common_vendor.p({
          text: "加载中..."
        })
      } : common_vendor.e({
        o: common_vendor.f(filteredList.value, (item, k0, i0) => {
          return {
            a: common_vendor.t(getLabel(item)),
            b: common_vendor.t(getVal(item)),
            c: "b3b5fe10-4-" + i0,
            d: getVal(item),
            e: common_vendor.o(($event) => toggleSelect(item), getVal(item))
          };
        }),
        p: common_vendor.p({
          name: "plus-circle",
          color: "#2979ff",
          size: "36"
        }),
        q: filteredList.value.length === 0
      }, filteredList.value.length === 0 ? {
        r: common_vendor.p({
          mode: "search",
          text: "无数据",
          marginTop: "30"
        })
      } : {}), {
        s: common_vendor.t(selectedList.value.length),
        t: selectedList.value.length > 0
      }, selectedList.value.length > 0 ? {
        v: common_vendor.o(clearAll, "a7")
      } : {}, {
        w: common_vendor.f(filteredSelectedList.value, (item, k0, i0) => {
          return {
            a: common_vendor.t(getLabel(item)),
            b: common_vendor.t(getVal(item)),
            c: "b3b5fe10-6-" + i0,
            d: "sel_" + getVal(item),
            e: common_vendor.o(($event) => toggleSelect(item), "sel_" + getVal(item))
          };
        }),
        x: common_vendor.p({
          name: "minus-circle",
          color: "#fa3534",
          size: "36"
        }),
        y: filteredSelectedList.value.length === 0
      }, filteredSelectedList.value.length === 0 ? {
        z: common_vendor.p({
          mode: "data",
          text: "未选择",
          marginTop: "30"
        })
      } : {}, {
        A: common_vendor.o(confirm, "6a"),
        B: common_vendor.p({
          type: "primary",
          shape: "circle",
          size: "normal",
          customStyle: "width: 100%; height: 80rpx; font-size: 32rpx;"
        }),
        C: common_vendor.o(() => {
        }, "7f"),
        D: common_vendor.o(() => {
        }, "c3"),
        E: common_vendor.o(closePopup, "85")
      }) : {});
    };
  }
};
const Component = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["__scopeId", "data-v-b3b5fe10"]]);
wx.createComponent(Component);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/components/select-multiple/select-multiple.js.map
