"use strict";
const common_vendor = require("../../common/vendor.js");
let vk = common_vendor.index.vk;
const _sfc_main = {
  data() {
    return {
      statusBarHeight: 20,
      form1: {
        agreement: false,
        mobile: "",
        password: "",
        password2: "",
        code: "",
        type: "register"
      },
      scrollTop: 0,
      isRotate: false,
      logoImage: "/static/logo.png"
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
      common_vendor.index.__f__("log", "at pages/login/register.vue:129", "init: ", options);
    },
    pageTo(path) {
      vk.navigateTo(path);
    },
    checkboxChange(e) {
      let that = this;
      let value = e.detail.value || [];
      if (value.length > 0 && value[0]) {
        that.form1.agreement = true;
      } else {
        that.form1.agreement = false;
      }
    },
    // 登录(手机号+验证码) 不存在会自动注册
    loginBySms() {
      let that = this;
      if (that.isRotate)
        return false;
      const { agreement, mobile, code, password, password2 } = that.form1;
      if (!agreement) {
        vk.toast("请阅读并同意用户服务及隐私协议", "none");
        return;
      }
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
      vk.userCenter.loginBySms({
        data: that.form1,
        success: (data) => {
          that.isRotate = false;
          if (data.type == "login") {
            vk.toast("登录成功!");
          } else {
            vk.toast("注册成功!");
          }
          setTimeout(() => {
            let pages = getCurrentPages();
            if (pages.length > 1) {
              vk.navigateBack();
            } else {
              vk.navigateToHome();
            }
          }, 1e3);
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
    b: $data.logoImage,
    c: common_vendor.p({
      name: "phone",
      size: "20",
      color: "#B89D6A"
    }),
    d: $data.form1.mobile,
    e: common_vendor.o(($event) => $data.form1.mobile = $event.detail.value, "ed"),
    f: common_vendor.p({
      name: "lock",
      size: "20",
      color: "#B89D6A"
    }),
    g: $data.form1.password,
    h: common_vendor.o(($event) => $data.form1.password = $event.detail.value, "96"),
    i: common_vendor.p({
      name: "lock",
      size: "20",
      color: "#B89D6A"
    }),
    j: $data.form1.password2,
    k: common_vendor.o(($event) => $data.form1.password2 = $event.detail.value, "3a"),
    l: common_vendor.p({
      name: "coupon",
      size: "20",
      color: "#B89D6A"
    }),
    m: $data.form1.code,
    n: common_vendor.o(($event) => $data.form1.code = $event.detail.value, "b3"),
    o: common_vendor.p({
      seconds: "60",
      mobile: $data.form1.mobile,
      type: "register",
      ["custom-style"]: "font-size: 26rpx; color: #2D503E; font-weight: 500;"
    }),
    p: common_vendor.o((...args) => $options.loginBySms && $options.loginBySms(...args), "75"),
    q: $data.form1.agreement,
    r: common_vendor.o((...args) => $options.checkboxChange && $options.checkboxChange(...args), "a8")
  };
}
const MiniProgramPage = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["render", _sfc_render], ["__scopeId", "data-v-838b72c9"]]);
_sfc_main.__runtimeHooks = 3;
wx.createPage(MiniProgramPage);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/pages/login/register.js.map
