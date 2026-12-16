"use strict";
const common_vendor = require("../../common/vendor.js");
const _sfc_main = {
  data() {
    return {
      loading: false,
      list: [],
      refreshing: false
    };
  },
  onShow() {
    this.loadData();
  },
  methods: {
    async loadData(fromRefresh = false) {
      if (this.loading)
        return;
      this.loading = true;
      if (fromRefresh)
        this.refreshing = true;
      try {
        const card = vk.getVuex("$user.employeeInfo.card") || "";
        if (!card) {
          common_vendor.index.showToast({ title: "未获取到员工信息", icon: "none" });
          return;
        }
        const res = await vk.callFunction({
          url: "admin/hrm/contract-sign/sys/getDetail",
          title: "加载中...",
          data: {
            card,
            status: 4
            // 待签署           
          }
        });
        if (res.code === 0) {
          this.list = res.rows || [];
        } else {
          common_vendor.index.showToast({ title: res.msg || "查询失败", icon: "none" });
        }
      } catch (e) {
        common_vendor.index.showToast({ title: "网络异常", icon: "none" });
        common_vendor.index.__f__("error", "at pages/contact-sign/index.vue:89", e);
      } finally {
        this.loading = false;
        if (fromRefresh)
          this.refreshing = false;
      }
    },
    onRefresh() {
      if (this.loading)
        return;
      this.loadData(true);
    },
    goSign(item) {
      if (!item.contract_sign_file) {
        return vk.alert("没有添加合约文件！");
      }
      common_vendor.index.navigateTo({
        url: `/pages/contact-sign/sign?_id=${item._id}`
      });
    },
    formatDate(val) {
      if (!val)
        return "";
      const d = new Date(val);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
  }
};
if (!Array) {
  const _component_u_refresh = common_vendor.resolveComponent("u-refresh");
  const _component_u_loading_icon = common_vendor.resolveComponent("u-loading-icon");
  const _easycom_u_empty2 = common_vendor.resolveComponent("u-empty");
  const _easycom_u_icon2 = common_vendor.resolveComponent("u-icon");
  (_component_u_refresh + _component_u_loading_icon + _easycom_u_empty2 + _easycom_u_icon2)();
}
const _easycom_u_empty = () => "../../uni_modules/vk-uview-ui/components/u-empty/u-empty.js";
const _easycom_u_icon = () => "../../uni_modules/vk-uview-ui/components/u-icon/u-icon.js";
if (!Math) {
  (_easycom_u_empty + _easycom_u_icon)();
}
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return common_vendor.e({
    a: common_vendor.o($options.onRefresh, "ce"),
    b: common_vendor.p({
      ["refresher-triggered"]: $data.refreshing,
      color: "#B89D6A"
    }),
    c: $data.loading
  }, $data.loading ? {
    d: common_vendor.p({
      mode: "circle",
      text: "加载中...",
      color: "#B89D6A"
    })
  } : $data.list.length === 0 ? {
    f: common_vendor.p({
      text: "暂无待签合约",
      mode: "list",
      color: "#949494"
    })
  } : {
    g: common_vendor.f($data.list, (item, k0, i0) => {
      var _a, _b;
      return {
        a: common_vendor.t(((_a = _ctx.vk.getVuex("$user.employeeInfo")) == null ? void 0 : _a.employee_name) || item.card),
        b: common_vendor.t(((_b = item.contractInfo) == null ? void 0 : _b.contract_sign_name) || item.contract_sign_id),
        c: common_vendor.t($options.formatDate(item.sign_date)),
        d: "8952f657-3-" + i0,
        e: item._id,
        f: common_vendor.o(($event) => $options.goSign(item), item._id)
      };
    }),
    h: common_vendor.p({
      name: "arrow-right",
      color: "#B89D6A",
      size: "20"
    })
  }, {
    e: $data.list.length === 0,
    i: $data.refreshing,
    j: common_vendor.o((...args) => $options.onRefresh && $options.onRefresh(...args), "22")
  });
}
const MiniProgramPage = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["render", _sfc_render], ["__scopeId", "data-v-8952f657"]]);
wx.createPage(MiniProgramPage);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/pages/contact-sign/index.js.map
