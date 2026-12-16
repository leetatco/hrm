"use strict";
const common_vendor = require("../../common/vendor.js");
let vk = common_vendor.index.vk;
const _sfc_main = {
  data() {
    return {
      statusBarHeight: 20,
      // 状态栏高度
      form1: {
        mobile: "",
        password: "",
        password2: "",
        code: ""
      },
      scrollTop: 0,
      isRotate: false
    };
  },
  onPageScroll(e) {
    this.scrollTop = e.scrollTop;
  },
  onLoad(options) {
    vk = common_vendor.index.vk;
    this.initLayout();
    this.init(options);
  },
  onReady() {
  },
  onShow() {
  },
  onHide() {
  },
  onPullDownRefresh() {
    setTimeout(() => {
      common_vendor.index.stopPullDownRefresh();
    }, 1e3);
  },
  onShareAppMessage(options) {
  },
  methods: {
    initLayout() {
      try {
        const sysInfo = common_vendor.index.getSystemInfoSync();
        this.statusBarHeight = sysInfo.statusBarHeight || 20;
      } catch (e) {
        this.statusBarHeight = 20;
      }
    },
    init(options = {}) {
      common_vendor.index.__f__("log", "at pages/login/forget.vue:113", "init: ", options);
    },
    pageTo(path) {
      vk.navigateTo(path);
    },
    resetPassword() {
      let that = this;
      const { mobile, code, password, password2 } = that.form1;
      if (that.isRotate)
        return false;
      if (!vk.pubfn.test(mobile, "mobile")) {
        vk.toast("请输入正确的手机号码", "none");
        return;
      }
      if (!vk.pubfn.test(password, "pwd")) {
        vk.toast("密码以字母开头，长度在6~18之间，只能包含字母、数字和下划线", "none");
        return;
      }
      if (!vk.pubfn.test(password2, "pwd")) {
        vk.toast("密码以字母开头，长度在6~18之间，只能包含字母、数字和下划线", "none");
        return;
      }
      if (password != password2) {
        vk.toast("两次密码必须相同!", "none");
        return;
      }
      if (!vk.pubfn.test(code, "mobileCode")) {
        vk.toast("验证码格式为6位数字", "none");
        return;
      }
      that.isRotate = true;
      vk.userCenter.resetPasswordByMobile({
        data: that.form1,
        success: (data) => {
          that.isRotate = false;
          vk.alert("密码重置成功,新密码为:" + password, () => {
            vk.redirectTo("../index/index");
          });
        },
        complete: () => {
          that.isRotate = false;
        }
      });
    }
  },
  computed: {}
};
if (!Array) {
  const _easycom_u_icon2 = common_vendor.resolveComponent("u-icon");
  const _easycom_vk_data_verification_code2 = common_vendor.resolveComponent("vk-data-verification-code");
  (_easycom_u_icon2 + _easycom_vk_data_verification_code2)();
}
const _easycom_u_icon = () => "../../uni_modules/vk-uview-ui/components/u-icon/u-icon.js";
const _easycom_vk_data_verification_code = () => "../../uni_modules/vk-unicloud/components/vk-data-verification-code/vk-data-verification-code.js";
if (!Math) {
  (_easycom_u_icon + _easycom_vk_data_verification_code)();
}
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return {
    a: $data.statusBarHeight + "px",
    b: common_vendor.p({
      name: "lock",
      size: "40",
      color: "#2D503E"
    }),
    c: common_vendor.p({
      name: "phone",
      size: "20",
      color: "#B89D6A"
    }),
    d: $data.form1.mobile,
    e: common_vendor.o(($event) => $data.form1.mobile = $event.detail.value, "c7"),
    f: common_vendor.p({
      name: "lock",
      size: "20",
      color: "#B89D6A"
    }),
    g: $data.form1.password,
    h: common_vendor.o(($event) => $data.form1.password = $event.detail.value, "8f"),
    i: common_vendor.p({
      name: "lock",
      size: "20",
      color: "#B89D6A"
    }),
    j: $data.form1.password2,
    k: common_vendor.o(($event) => $data.form1.password2 = $event.detail.value, "32"),
    l: common_vendor.p({
      name: "coupon",
      size: "20",
      color: "#B89D6A"
    }),
    m: $data.form1.code,
    n: common_vendor.o(($event) => $data.form1.code = $event.detail.value, "2b"),
    o: common_vendor.p({
      ["check-user-exist"]: true,
      seconds: "60",
      mobile: $data.form1.mobile,
      type: "reset-pwd",
      ["custom-style"]: "font-size: 26rpx; color: #2D503E; font-weight: 500;"
    }),
    p: common_vendor.o((...args) => $options.resetPassword && $options.resetPassword(...args), "23")
  };
}
const MiniProgramPage = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["render", _sfc_render], ["__scopeId", "data-v-79044ba6"]]);
_sfc_main.__runtimeHooks = 3;
wx.createPage(MiniProgramPage);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/pages/login/forget.js.map
