"use strict";
const common_vendor = require("../../common/vendor.js");
const _sfc_main = {
  data() {
    return {
      showOldPassword: false,
      showNewPassword: false,
      showConfirmPassword: false,
      isLoading: false,
      password: {
        oldPassword: "",
        newPassword: "",
        passwordConfirmation: ""
      },
      rules: {
        oldPassword: [{
          required: true,
          message: "请输入原密码",
          trigger: ["blur", "change"]
        }],
        newPassword: [
          {
            required: true,
            message: "请输入新密码",
            trigger: ["blur", "change"]
          },
          {
            min: 6,
            max: 20,
            message: "密码长度需在6-20位之间",
            trigger: ["blur", "change"]
          },
          {
            pattern: /^(?=.*[a-zA-Z])(?=.*\d)/,
            message: "密码需包含字母和数字",
            trigger: ["blur", "change"]
          }
        ],
        passwordConfirmation: [
          {
            required: true,
            message: "请确认新密码",
            trigger: ["blur", "change"]
          },
          {
            validator: (rule, value, callback) => {
              if (value !== this.password.newPassword) {
                callback(new Error("两次输入的密码不一致"));
              } else {
                callback();
              }
            },
            trigger: ["blur", "change"]
          }
        ]
      }
    };
  },
  computed: {
    canSubmit() {
      return this.password.oldPassword && this.password.newPassword && this.password.passwordConfirmation && this.password.newPassword.length >= 6 && this.password.newPassword.length <= 20 && /[a-zA-Z]/.test(this.password.newPassword) && /\d/.test(this.password.newPassword) && this.password.newPassword === this.password.passwordConfirmation;
    }
  },
  onLoad() {
    common_vendor.index.setNavigationBarTitle({
      title: "修改密码"
    });
  },
  methods: {
    ...common_vendor.mapMutations(["logout"]),
    navBack() {
      common_vendor.index.navigateBack();
    },
    submitForm() {
      this.$refs.form.validate((valid) => {
        if (valid) {
          this.save(this.password);
        }
      });
    },
    resetForm() {
      this.password = {
        oldPassword: "",
        newPassword: "",
        passwordConfirmation: ""
      };
      this.showOldPassword = false;
      this.showNewPassword = false;
      this.showConfirmPassword = false;
      this.$refs.form.resetFields();
    },
    async save(formData) {
      this.isLoading = true;
      try {
        vk.userCenter.updatePwd({
          data: {
            ...formData
          },
          success: (data) => {
            common_vendor.index.showModal({
              title: "修改成功",
              content: "密码修改成功，请重新登录",
              showCancel: false,
              confirmText: "重新登录",
              confirmColor: "#2D503E",
              success: (modalRes) => {
                if (modalRes.confirm) {
                  vk.userCenter.logout({
                    success: (data2) => {
                      vk.navigateToLogin();
                    },
                    fail: (err) => {
                      common_vendor.index.__f__("error", "at pages/pwd/update-password.vue:245", "退出登录失败:", err);
                      common_vendor.index.showToast({
                        title: "切换失败，请重试",
                        icon: "none"
                      });
                    }
                  });
                }
              }
            });
          },
          fail: () => {
            common_vendor.index.showToast({
              title: "修改失败",
              icon: "none",
              duration: 2e3
            });
          }
        });
      } catch (e) {
        common_vendor.index.__f__("error", "at pages/pwd/update-password.vue:266", "修改密码失败:", e);
        common_vendor.index.showToast({
          title: "网络错误，请稍后重试",
          icon: "none",
          duration: 2e3
        });
      } finally {
        this.isLoading = false;
      }
    }
  }
};
if (!Array) {
  const _easycom_u_icon2 = common_vendor.resolveComponent("u-icon");
  const _component_template = common_vendor.resolveComponent("template");
  const _easycom_u_input2 = common_vendor.resolveComponent("u-input");
  const _easycom_u_form_item2 = common_vendor.resolveComponent("u-form-item");
  const _easycom_u_form2 = common_vendor.resolveComponent("u-form");
  const _easycom_u_button2 = common_vendor.resolveComponent("u-button");
  const _easycom_u_loading_page2 = common_vendor.resolveComponent("u-loading-page");
  (_easycom_u_icon2 + _component_template + _easycom_u_input2 + _easycom_u_form_item2 + _easycom_u_form2 + _easycom_u_button2 + _easycom_u_loading_page2)();
}
const _easycom_u_icon = () => "../../uni_modules/vk-uview-ui/components/u-icon/u-icon.js";
const _easycom_u_input = () => "../../uni_modules/vk-uview-ui/components/u-input/u-input.js";
const _easycom_u_form_item = () => "../../uni_modules/vk-uview-ui/components/u-form-item/u-form-item.js";
const _easycom_u_form = () => "../../uni_modules/vk-uview-ui/components/u-form/u-form.js";
const _easycom_u_button = () => "../../uni_modules/vk-uview-ui/components/u-button/u-button.js";
const _easycom_u_loading_page = () => "../../uni_modules/vk-uview-ui/components/u-loading-page/u-loading-page.js";
if (!Math) {
  (_easycom_u_icon + _easycom_u_input + _easycom_u_form_item + _easycom_u_form + _easycom_u_button + _easycom_u_loading_page)();
}
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return common_vendor.e({
    a: common_vendor.p({
      name: "lock",
      size: "36",
      color: "#B89D6A"
    }),
    b: common_vendor.o(($event) => $data.showOldPassword = !$data.showOldPassword, "eb"),
    c: common_vendor.p({
      name: $data.showOldPassword ? "eye-fill" : "eye",
      size: "36",
      color: "#949494"
    }),
    d: common_vendor.o(($event) => $data.password.oldPassword = $event, "73"),
    e: common_vendor.p({
      type: $data.showOldPassword ? "text" : "password",
      placeholder: "请输入原密码",
      clearable: false,
      border: false,
      modelValue: $data.password.oldPassword
    }),
    f: common_vendor.p({
      label: "原密码",
      prop: "oldPassword",
      ["border-bottom"]: true
    }),
    g: common_vendor.p({
      name: "lock-open",
      size: "36",
      color: "#B89D6A"
    }),
    h: common_vendor.o(($event) => $data.showNewPassword = !$data.showNewPassword, "e5"),
    i: common_vendor.p({
      name: $data.showNewPassword ? "eye-fill" : "eye",
      size: "36",
      color: "#949494"
    }),
    j: common_vendor.o(($event) => $data.password.newPassword = $event, "38"),
    k: common_vendor.p({
      type: $data.showNewPassword ? "text" : "password",
      placeholder: "请输入新密码",
      clearable: false,
      border: false,
      modelValue: $data.password.newPassword
    }),
    l: common_vendor.p({
      label: "新密码",
      prop: "newPassword",
      ["border-bottom"]: true
    }),
    m: common_vendor.p({
      name: "checkmark-circle",
      size: "36",
      color: "#B89D6A"
    }),
    n: common_vendor.o(($event) => $data.showConfirmPassword = !$data.showConfirmPassword, "e3"),
    o: common_vendor.p({
      name: $data.showConfirmPassword ? "eye-fill" : "eye",
      size: "36",
      color: "#949494"
    }),
    p: common_vendor.o($options.submitForm, "ca"),
    q: common_vendor.o(($event) => $data.password.passwordConfirmation = $event, "eb"),
    r: common_vendor.p({
      type: $data.showConfirmPassword ? "text" : "password",
      placeholder: "请再次输入新密码",
      clearable: false,
      border: false,
      modelValue: $data.password.passwordConfirmation
    }),
    s: common_vendor.p({
      label: "确认新密码",
      prop: "passwordConfirmation",
      ["border-bottom"]: true
    }),
    t: common_vendor.sr("form", "451fa565-0"),
    v: common_vendor.p({
      model: $data.password,
      rules: $data.rules,
      ["label-position"]: "top"
    }),
    w: $data.password.newPassword.length >= 6
  }, $data.password.newPassword.length >= 6 ? {
    x: common_vendor.p({
      name: "checkmark",
      size: "24",
      color: "#2D503E"
    })
  } : {
    y: common_vendor.p({
      name: "close",
      size: "24",
      color: "#E74C3C"
    })
  }, {
    z: /[a-zA-Z]/.test($data.password.newPassword)
  }, /[a-zA-Z]/.test($data.password.newPassword) ? {
    A: common_vendor.p({
      name: "checkmark",
      size: "24",
      color: "#2D503E"
    })
  } : {
    B: common_vendor.p({
      name: "close",
      size: "24",
      color: "#E74C3C"
    })
  }, {
    C: /\d/.test($data.password.newPassword)
  }, /\d/.test($data.password.newPassword) ? {
    D: common_vendor.p({
      name: "checkmark",
      size: "24",
      color: "#2D503E"
    })
  } : {
    E: common_vendor.p({
      name: "close",
      size: "24",
      color: "#E74C3C"
    })
  }, {
    F: $data.password.newPassword && $data.password.passwordConfirmation && $data.password.newPassword === $data.password.passwordConfirmation
  }, $data.password.newPassword && $data.password.passwordConfirmation && $data.password.newPassword === $data.password.passwordConfirmation ? {
    G: common_vendor.p({
      name: "checkmark",
      size: "24",
      color: "#2D503E"
    })
  } : {
    H: common_vendor.p({
      name: "close",
      size: "24",
      color: "#E74C3C"
    })
  }, {
    I: common_vendor.o($options.submitForm, "4d"),
    J: common_vendor.p({
      shape: "circle",
      disabled: !$options.canSubmit,
      customStyle: {
        height: "60rpx",
        fontSize: "30rpx",
        marginTop: "70rpx",
        background: "#E8F0EC",
        color: "#B89D6A",
        border: "none"
      }
    }),
    K: common_vendor.o((...args) => $options.resetForm && $options.resetForm(...args), "fa"),
    L: common_vendor.p({
      name: "info-circle",
      size: "32",
      color: "#2D503E"
    }),
    M: common_vendor.p({
      loading: $data.isLoading,
      ["loading-text"]: "修改中...",
      color: "#B89D6A",
      bgColor: "#F8F6F1"
    })
  });
}
const MiniProgramPage = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["render", _sfc_render], ["__scopeId", "data-v-451fa565"]]);
wx.createPage(MiniProgramPage);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/pages/pwd/update-password.js.map
