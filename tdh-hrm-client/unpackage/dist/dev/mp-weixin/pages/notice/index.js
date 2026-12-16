"use strict";
const common_vendor = require("../../common/vendor.js");
const _sfc_main = {
  data() {
    return {
      statusBarHeight: 20,
      // 状态栏高度
      pageTitle: "系统通知",
      pageLoading: false,
      loading: false,
      refreshing: false,
      // 搜索和筛选
      searchKeyword: "",
      activeFilter: "unread",
      filterTags: [
        {
          label: "未读",
          value: "unread"
        },
        {
          label: "已读",
          value: "read"
        },
        {
          label: "全部",
          value: "all"
        }
      ],
      // 通知数据
      notices: [],
      unreadCount: 0,
      // 分页
      pagination: {
        pageIndex: 1,
        pageSize: 15,
        total: 0
      },
      hasMore: true,
      loadmoreStatus: "loadmore",
      // 错误信息
      errorMessage: "",
      // 底部导航
      tabbar: [
        {
          iconPath: "/static/icon_home.png",
          selectedIconPath: "/static/icon_home_sel.png",
          pagePath: "/pages/index/index",
          text: "首页"
        },
        {
          iconPath: "/static/icon_msg.png",
          selectedIconPath: "/static/icon_msg_sel.png",
          pagePath: "/pages/notice/index",
          text: "消息"
        },
        {
          iconPath: "/static/icon_mailList.png",
          selectedIconPath: "/static/icon_mailList_sel.png",
          pagePath: "/pages/contacts/index",
          text: "通讯录"
        },
        {
          iconPath: "/static/icon_user.png",
          selectedIconPath: "/static/icon_user_sel.png",
          pagePath: "/pages/user/index",
          text: "我的"
        }
      ]
    };
  },
  onLoad(options) {
    const sysInfo = common_vendor.index.getSystemInfoSync();
    this.statusBarHeight = sysInfo.statusBarHeight || 20;
    if (options.filter) {
      this.activeFilter = options.filter;
    }
    if (this.activeFilter === "unread") {
      this.pageTitle = "未读通知";
    } else if (this.activeFilter === "read") {
      this.pageTitle = "已读通知";
    }
    this.initPage();
  },
  onShow() {
    this.refreshData();
  },
  onPullDownRefresh() {
    this.onRefresh();
  },
  methods: {
    async initPage() {
      this.pageLoading = true;
      await this.loadUnreadCount();
      await this.loadNotices(true);
      this.pageLoading = false;
    },
    goBack() {
      common_vendor.index.navigateBack();
    },
    beforeTabSwitch(index) {
      return true;
    },
    handleSearch(value) {
      if (!value) {
        common_vendor.index.showToast({
          title: "请输入搜索内容",
          icon: "none"
        });
        return;
      }
      this.searchKeyword = value;
      this.refreshData();
    },
    handleClearSearch() {
      this.searchKeyword = "";
      this.refreshData();
    },
    changeFilter(filter) {
      if (this.activeFilter === filter)
        return;
      this.activeFilter = filter;
      this.pageTitle = this.getPageTitleByFilter(filter);
      this.refreshData();
    },
    getPageTitleByFilter(filter) {
      const map = {
        "unread": "未读通知",
        "read": "已读通知",
        "all": "全部通知"
      };
      return map[filter] || "系统通知";
    },
    getTypeText(type) {
      const map = {
        "system": "",
        "announce": "公告",
        "remind": "提醒",
        "task_assigned": "新任务",
        "task_resubmitted": "新重新提交任务",
        "process_end": "流程结束",
        "approve": "同意",
        "reject": "驳回",
        "return": "退回",
        "transfer": "转办",
        "add_sign": "加签",
        "add_sign_complete": "加签完成",
        "confirm": "确认",
        "resubmit": "重新提交",
        "withdraw": "撤回",
        "create": "创建",
        "complete": "完成"
      };
      return map[type] !== void 0 ? map[type] : type;
    },
    getShortContent(content) {
      if (!content)
        return "无内容";
      if (content.length > 60) {
        return content.substring(0, 60) + "...";
      }
      return content;
    },
    formatTime(timestamp) {
      if (!timestamp)
        return "未知时间";
      try {
        const date = new Date(timestamp);
        const now = /* @__PURE__ */ new Date();
        const diff = now - date;
        const dayDiff = Math.floor(diff / (24 * 60 * 60 * 1e3));
        if (dayDiff === 0) {
          return date.getHours().toString().padStart(2, "0") + ":" + date.getMinutes().toString().padStart(2, "0");
        } else if (dayDiff === 1) {
          return "昨天";
        } else if (dayDiff < 7) {
          return dayDiff + "天前";
        } else {
          return date.getFullYear() + "-" + (date.getMonth() + 1).toString().padStart(2, "0") + "-" + date.getDate().toString().padStart(2, "0");
        }
      } catch (error) {
        return "时间错误";
      }
    },
    buildRequestParams(isRefresh = false) {
      const params = {
        pageIndex: isRefresh ? 1 : this.pagination.pageIndex,
        pageSize: this.pagination.pageSize,
        userInfo: this.vk.getVuex("$user.userInfo")
      };
      if (this.activeFilter !== "all") {
        params.status = this.activeFilter;
      }
      if (this.searchKeyword) {
        params.title = this.searchKeyword;
        params.content = this.searchKeyword;
      }
      return params;
    },
    async loadNotices(isRefresh = false) {
      if (this.loading && !isRefresh)
        return;
      this.loading = true;
      this.loadmoreStatus = "loading";
      try {
        const params = this.buildRequestParams(isRefresh);
        const res = await this.vk.callFunction({
          url: "admin/bpmn/notification/pub/getList",
          title: "加载中...",
          data: params
        });
        if (res.code === 0) {
          const data = res.data || {};
          const newNotices = data.rows || [];
          const total = data.total || 0;
          if (isRefresh) {
            this.notices = newNotices;
            this.pagination.pageIndex = 1;
          } else {
            this.notices = [...this.notices, ...newNotices];
          }
          this.pagination.total = total;
          this.hasMore = this.notices.length < total;
          this.loadmoreStatus = this.hasMore ? "loadmore" : "nomore";
          await this.loadUnreadCount();
        } else {
          common_vendor.index.showToast({
            title: res.msg || "加载失败",
            icon: "none"
          });
        }
      } catch (error) {
        common_vendor.index.__f__("error", "at pages/notice/index.vue:391", "加载通知失败:", error);
        common_vendor.index.showToast({
          title: "加载失败，请重试",
          icon: "none"
        });
      } finally {
        this.loading = false;
        this.refreshing = false;
        common_vendor.index.stopPullDownRefresh();
      }
    },
    async loadUnreadCount() {
      try {
        const res = await this.vk.callFunction({
          url: "admin/bpmn/notification/pub/getUnreadCount",
          data: {
            userInfo: this.vk.getVuex("$user.userInfo")
          }
        });
        if (res.code === 0) {
          this.unreadCount = res.data.count || 0;
          this.tabbar[1].count = res.data.count || 0;
        }
      } catch (error) {
        common_vendor.index.__f__("error", "at pages/notice/index.vue:417", "加载未读数量失败:", error);
      }
    },
    viewNoticeDetail(item) {
      if (item.status === "unread") {
        this.markAsRead(item);
      }
      if (item.data && item.data.application_id) {
        this.handleApplication(item.data.application_id);
        return;
      }
      common_vendor.index.showModal({
        title: item.title || "通知详情",
        content: item.content || "无内容",
        showCancel: false,
        confirmText: "知道了"
      });
    },
    async markAsRead(item) {
      if (item.status === "read")
        return;
      try {
        const res = await this.vk.callFunction({
          url: "admin/bpmn/notification/pub/markAsRead",
          title: "处理中...",
          data: {
            notification_id: item._id,
            userInfo: this.vk.getVuex("$user.userInfo")
          }
        });
        if (res.code === 0) {
          item.status = "read";
          this.unreadCount = Math.max(0, this.unreadCount - 1);
          common_vendor.index.showToast({
            title: "已标记为已读",
            icon: "success"
          });
        } else {
          common_vendor.index.showToast({
            title: res.msg || "操作失败",
            icon: "none"
          });
        }
      } catch (error) {
        common_vendor.index.__f__("error", "at pages/notice/index.vue:467", "标记为已读失败:", error);
        common_vendor.index.showToast({
          title: "操作失败",
          icon: "none"
        });
      }
    },
    async markAllAsRead() {
      if (this.unreadCount === 0) {
        common_vendor.index.showToast({
          title: "暂无未读通知",
          icon: "none"
        });
        return;
      }
      common_vendor.index.showModal({
        title: "提示",
        content: `确定要将所有未读通知标记为已读吗？`,
        success: async (res) => {
          if (res.confirm) {
            try {
              const result = await this.vk.callFunction({
                url: "admin/bpmn/notification/pub/markAllAsRead",
                title: "处理中...",
                data: {
                  userInfo: this.vk.getVuex("$user.userInfo")
                }
              });
              if (result.code === 0) {
                this.notices.forEach((item) => {
                  if (item.status === "unread") {
                    item.status = "read";
                  }
                });
                this.unreadCount = 0;
                common_vendor.index.showToast({
                  title: "全部标记为已读成功",
                  icon: "success"
                });
              } else {
                common_vendor.index.showToast({
                  title: result.msg || "操作失败",
                  icon: "none"
                });
              }
            } catch (error) {
              common_vendor.index.__f__("error", "at pages/notice/index.vue:517", "全部标记为已读失败:", error);
              common_vendor.index.showToast({
                title: "操作失败",
                icon: "none"
              });
            }
          }
        }
      });
    },
    handleApplication(applicationId) {
      common_vendor.index.navigateTo({
        url: `/pages/workflow/application-form/list`
      });
    },
    refreshData() {
      this.refreshing = true;
      this.loadNotices(true);
    },
    onRefresh() {
      this.refreshData();
    },
    loadMore() {
      if (this.loading || !this.hasMore)
        return;
      this.pagination.pageIndex++;
      this.loadNotices();
    }
  }
};
if (!Array) {
  const _easycom_u_search2 = common_vendor.resolveComponent("u-search");
  const _easycom_u_tag2 = common_vendor.resolveComponent("u-tag");
  const _easycom_u_icon2 = common_vendor.resolveComponent("u-icon");
  const _easycom_u_button2 = common_vendor.resolveComponent("u-button");
  const _component_u_refresh = common_vendor.resolveComponent("u-refresh");
  const _component_u_loading_icon = common_vendor.resolveComponent("u-loading-icon");
  const _easycom_u_empty2 = common_vendor.resolveComponent("u-empty");
  const _easycom_u_loadmore2 = common_vendor.resolveComponent("u-loadmore");
  const _easycom_u_tabbar2 = common_vendor.resolveComponent("u-tabbar");
  const _easycom_u_loading_page2 = common_vendor.resolveComponent("u-loading-page");
  (_easycom_u_search2 + _easycom_u_tag2 + _easycom_u_icon2 + _easycom_u_button2 + _component_u_refresh + _component_u_loading_icon + _easycom_u_empty2 + _easycom_u_loadmore2 + _easycom_u_tabbar2 + _easycom_u_loading_page2)();
}
const _easycom_u_search = () => "../../uni_modules/vk-uview-ui/components/u-search/u-search.js";
const _easycom_u_tag = () => "../../uni_modules/vk-uview-ui/components/u-tag/u-tag.js";
const _easycom_u_icon = () => "../../uni_modules/vk-uview-ui/components/u-icon/u-icon.js";
const _easycom_u_button = () => "../../uni_modules/vk-uview-ui/components/u-button/u-button.js";
const _easycom_u_empty = () => "../../uni_modules/vk-uview-ui/components/u-empty/u-empty.js";
const _easycom_u_loadmore = () => "../../uni_modules/vk-uview-ui/components/u-loadmore/u-loadmore.js";
const _easycom_u_tabbar = () => "../../uni_modules/vk-uview-ui/components/u-tabbar/u-tabbar.js";
const _easycom_u_loading_page = () => "../../uni_modules/vk-uview-ui/components/u-loading-page/u-loading-page.js";
if (!Math) {
  (_easycom_u_search + _easycom_u_tag + _easycom_u_icon + _easycom_u_button + _easycom_u_empty + _easycom_u_loadmore + _easycom_u_tabbar + _easycom_u_loading_page)();
}
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return common_vendor.e({
    a: $data.statusBarHeight + "px",
    b: common_vendor.o($options.handleSearch, "9e"),
    c: common_vendor.o($options.handleClearSearch, "b3"),
    d: common_vendor.o(($event) => $data.searchKeyword = $event, "3d"),
    e: common_vendor.p({
      placeholder: "搜索通知内容",
      shape: "round",
      showAction: false,
      height: "76",
      modelValue: $data.searchKeyword
    }),
    f: common_vendor.f($data.filterTags, (tag, k0, i0) => {
      return {
        a: tag.value,
        b: common_vendor.o(($event) => $options.changeFilter(tag.value), tag.value),
        c: common_vendor.n($data.activeFilter === tag.value ? "tag-active" : "tag-inactive"),
        d: "a41149ed-1-" + i0,
        e: common_vendor.p({
          text: tag.label,
          size: "default",
          plain: $data.activeFilter !== tag.value
        })
      };
    }),
    g: $data.unreadCount > 0
  }, $data.unreadCount > 0 ? {
    h: common_vendor.p({
      name: "checkmark-circle",
      size: "16",
      color: "#ffffff"
    })
  } : {}, {
    i: common_vendor.o($options.markAllAsRead, "55"),
    j: common_vendor.p({
      size: "mini",
      shape: "circle",
      disabled: $data.unreadCount === 0
    }),
    k: common_vendor.o($options.onRefresh, "ca"),
    l: common_vendor.p({
      ["refresher-triggered"]: $data.refreshing
    }),
    m: $data.loading && $data.notices.length === 0
  }, $data.loading && $data.notices.length === 0 ? {
    n: common_vendor.p({
      size: "36",
      text: "加载中...",
      color: "#B89D6A"
    })
  } : !$data.loading && $data.notices.length === 0 ? {
    p: common_vendor.p({
      mode: "data",
      icon: "http://cdn.uviewui.com/uview/empty/data.png",
      text: "暂无通知"
    })
  } : {
    q: common_vendor.f($data.notices, (item, index, i0) => {
      return common_vendor.e({
        a: item.status === "unread"
      }, item.status === "unread" ? {} : {
        b: "a41149ed-7-" + i0,
        c: common_vendor.p({
          name: "checkmark-circle-fill",
          size: "20",
          color: "#2D503E"
        })
      }, {
        d: common_vendor.t(item.title || "无标题"),
        e: item.type && $options.getTypeText(item.type)
      }, item.type && $options.getTypeText(item.type) ? {
        f: "a41149ed-8-" + i0,
        g: common_vendor.p({
          text: $options.getTypeText(item.type),
          size: "mini",
          shape: "circle",
          plain: true
        })
      } : {}, {
        h: item.priority === "high"
      }, item.priority === "high" ? {} : {}, {
        i: common_vendor.t($options.getShortContent(item.content)),
        j: "a41149ed-9-" + i0,
        k: common_vendor.t($options.formatTime(item.create_time)),
        l: item.sender
      }, item.sender ? {
        m: common_vendor.t(item.sender)
      } : {}, {
        n: item.status === "unread"
      }, item.status === "unread" ? common_vendor.e({
        o: common_vendor.o(($event) => $options.markAsRead(item), item._id || index),
        p: "a41149ed-10-" + i0,
        q: common_vendor.p({
          size: "mini",
          shape: "circle",
          plain: true
        }),
        r: item.data && item.data.application_id
      }, item.data && item.data.application_id ? {
        s: common_vendor.o(($event) => $options.handleApplication(item.data.application_id), item._id || index),
        t: "a41149ed-11-" + i0,
        v: common_vendor.p({
          size: "mini",
          shape: "circle",
          plain: true
        })
      } : {}) : {}, {
        w: item._id || index,
        x: item.status === "unread" ? 1 : "",
        y: common_vendor.o(($event) => $options.viewNoticeDetail(item), item._id || index)
      });
    }),
    r: common_vendor.p({
      name: "clock",
      size: "12",
      color: "#949494"
    })
  }, {
    o: !$data.loading && $data.notices.length === 0,
    s: $data.hasMore
  }, $data.hasMore ? {
    t: common_vendor.p({
      status: $data.loadmoreStatus,
      color: "#949494"
    })
  } : $data.notices.length > 0 ? {} : {}, {
    v: $data.notices.length > 0,
    w: $data.refreshing,
    x: common_vendor.o((...args) => $options.onRefresh && $options.onRefresh(...args), "1b"),
    y: common_vendor.o((...args) => $options.loadMore && $options.loadMore(...args), "b6"),
    z: common_vendor.p({
      list: $data.tabbar,
      ["before-switch"]: $options.beforeTabSwitch,
      ["icon-size"]: "48",
      ["font-size"]: "20",
      ["border-top"]: true,
      ["active-color"]: "#B89D6A",
      ["inactive-color"]: "#999",
      ["bg-color"]: "#F8F6F1"
    }),
    A: common_vendor.p({
      loading: $data.pageLoading,
      bgColor: "#F8F6F1"
    })
  });
}
const MiniProgramPage = /* @__PURE__ */ common_vendor._export_sfc(_sfc_main, [["render", _sfc_render], ["__scopeId", "data-v-a41149ed"]]);
wx.createPage(MiniProgramPage);
//# sourceMappingURL=../../../.sourcemap/mp-weixin/pages/notice/index.js.map
