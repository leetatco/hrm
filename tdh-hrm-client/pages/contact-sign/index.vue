<template>
  <scroll-view
    class="unsign-list"
    scroll-y
    :refresher-enabled="true"
    :refresher-triggered="refreshing"
    @refresherrefresh="onRefresh"
  >
    <!-- 下拉刷新 -->
    <u-refresh slot="refresher" :refresher-triggered="refreshing" @refresh="onRefresh" color="#B89D6A" />

    <!-- 加载 -->
    <view v-if="loading" class="status-text">
      <u-loading-icon mode="circle" text="加载中..." color="#B89D6A"></u-loading-icon>
    </view>

    <!-- 空状态 -->
    <view v-else-if="list.length === 0" class="empty-state">
      <u-empty text="暂无待签合约" mode="list" color="#949494"></u-empty>
    </view>

    <!-- 列表 -->
    <view v-else class="list">
      <view
        v-for="item in list"
        :key="item._id"
        class="item"
        @click="goSign(item)"
      >
        <view class="item-header">
          <text class="name">{{ vk.getVuex('$user.employeeInfo')?.employee_name || item.card }}</text>
          <text class="sign-badge">待签署</text>
        </view>
        
        <view class="item-body">
          <text class="contract">{{ item.contractInfo?.contract_sign_name || item.contract_sign_id }}</text>
        </view>
        
        <view class="item-footer">
          <text class="date">签署日期：{{ formatDate(item.sign_date) }}</text>
          <u-icon name="arrow-right" color="#B89D6A" size="20"></u-icon>
        </view>
      </view>
    </view>
  </scroll-view>
</template>

<script>
export default {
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
      if (this.loading) return;
      this.loading = true;
      if (fromRefresh) this.refreshing = true;

      try {
        const card = vk.getVuex('$user.employeeInfo.card') || '';
        if (!card) {
          uni.showToast({ title: '未获取到员工信息', icon: 'none' });
          return;
        }

        const res = await vk.callFunction({
          url: 'admin/hrm/contract-sign/sys/getDetail',
          title: '加载中...',
          data: {           
              card,
              status: 4 // 待签署           
          }
        });

        if (res.code === 0) {
          this.list = res.rows || [];
        } else {
          uni.showToast({ title: res.msg || '查询失败', icon: 'none' });
        }
      } catch (e) {
        uni.showToast({ title: '网络异常', icon: 'none' });
        console.error(e);
      } finally {
        this.loading = false;
        if (fromRefresh) this.refreshing = false;
      }
    },

    onRefresh() {
      if (this.loading) return;
      this.loadData(true);
    },

    goSign(item) {
      if(!item.contract_sign_file){
        return vk.alert('没有添加合约文件！');
      }    
      uni.navigateTo({
        url: `/pages/contact-sign/sign?_id=${item._id}`
      });
    },

    formatDate(val) {
      if (!val) return '';
      const d = new Date(val);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
  }
};
</script>

<style lang="scss" scoped>
  /* ============================================================
     高端餐饮 · Fine Dining 主题变量
  ============================================================ */
  :root {
    --color-primary: #2D503E;           /* 主色：深墨绿 */
    --color-primary-light: #E8F0EC;     /* 浅墨绿底色 */
    --color-gold: #B89D6A;              /* 哑金 */
    --color-gold-light: #F6F1E8;        /* 米金底色 */
    --color-bg: #F8F6F1;                /* 象牙米背景 */
    --color-card: #FFFFFF;
    --color-title: #222222;
    --color-body: #555555;
    --color-placeholder: #949494;
    --color-line: #E4E1D9;              /* 浅茶灰分割线 */
    --shadow-card: 0 8rpx 24rpx rgba(45, 80, 62, 0.06);
    --shadow-hover: 0 14rpx 36rpx rgba(45, 80, 62, 0.10);
    --radius-lg: 20rpx;
    --radius-md: 16rpx;
    --radius-sm: 12rpx;
    --gap-xs: 8rpx;
    --gap-sm: 12rpx;
    --gap-md: 16rpx;
    --gap-lg: 24rpx;
    --gap-xl: 32rpx;
  }

  /* 页面容器 */
  .unsign-list {
    height: 100vh;
    background-color: var(--color-bg);
    background-image:
      radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
      radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
    box-sizing: border-box;
    padding: var(--gap-lg);
  }

  /* 加载中状态 */
  .status-text {
    display: flex;
    justify-content: center;
    padding-top: 200rpx;
    color: var(--color-placeholder);
    font-size: 32rpx;
  }

  /* 空状态 */
  .empty-state {
    padding-top: 100rpx;
  }

  /* ============================================================
     列表卡片
  ============================================================ */
  .list .item {
    background: var(--color-card);
    padding: var(--gap-lg);
    margin-bottom: var(--gap-md);
    border-radius: var(--radius-md);
    display: flex;
    flex-direction: column;
    gap: var(--gap-sm);
    box-shadow: var(--shadow-card);
    border: 1rpx solid var(--color-line);
    transition: all 0.22s ease;
    position: relative;
    overflow: hidden;
  }

  /* 卡片左侧装饰条 */
  .list .item::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 5rpx;
    background: var(--color-primary);
    border-radius: 5rpx 0 0 5rpx;
  }

  .list .item:active {
    background: #FFFEFB;
    transform: translateY(2rpx);
    box-shadow: var(--shadow-hover);
  }

  /* 头部：姓名 + 标签 */
  .item-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
  }

  .name {
    font-size: 32rpx;
    font-weight: 600;
    color: var(--color-title);
    flex: 1;
    margin-right: var(--gap-md);
  }

  .sign-badge {
    background: var(--color-primary-light);
    color: var(--color-primary);
    border: 1rpx solid var(--color-gold);
    padding: 6rpx 20rpx;
    border-radius: 30rpx;
    font-size: 24rpx;
    font-weight: 500;
    flex-shrink: 0;
  }

  /* 内容：合同名称 */
  .item-body {
    width: 100%;
  }

  .contract {
    font-size: 28rpx;
    color: var(--color-body);
    line-height: 1.5;
  }

  /* 底部：日期 + 箭头 */
  .item-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    margin-top: 4rpx;
  }

  .date {
    font-size: 24rpx;
    color: var(--color-placeholder);
  }
</style>