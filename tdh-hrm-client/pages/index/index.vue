<template>
	<view class="container">
		<!-- 真实内容 -->
		<view v-if="!pageLoading">
			<view class="top-section">
				<!-- 状态栏占位（与胶囊按钮对齐） -->
				<view class="status-bar" :style="{ height: statusBarHeight + 'px' }"></view>

				<!-- 用户头部 -->
				<view class="header">
					<view class="user-info">
						<u-avatar mode="square" :src="userInfo.avatar || '/static/txl/ico_logo_@3x.png'" size="86"
							class="hero-avatar"></u-avatar>
						<view class="user-detail">
							<text class="user-name">{{ userInfo.nickname || '欢迎回来' }}</text>
							<text class="user-greeting">{{ getGreeting() }}</text>
						</view>
					</view>
				</view>

				<!-- 搜索栏 -->
				<view class="search-box" v-if="hasLogin">
					<view class="search-inner" @click="onSearch">
						<u-icon name="search" size="32" color="#999"></u-icon>
						<text class="search-placeholder">搜索通知、公告...</text>
						<view class="search-btn">搜索</view>
					</view>
				</view>
			</view>

			<!-- 轮播图（白色背景，不透明） -->
			<view class="swiper-box" v-if="hasLogin">
				<u-swiper :list="swiperList.length ? swiperList : defaultSwiper" height="388"
					indicator-pos="bottomCenter" circular :autoplay="true" :interval="3000" :duration="500"
					bgColor="#ffffff" border-radius="16" @click="onSwiperClick"></u-swiper>
			</view>			

			<!-- ========== 常用功能（显示8个） ========== -->
			<view class="menu-box">
				<view class="section-header">
					<text class="section-title">常用功能</text>
					<text class="section-more" @click="viewAllFunctions">更多</text>
				</view>

				<u-grid :col="4" :border="false" :gap="6">
					<u-grid-item v-for="(item, index) in displayMenuList" :key="index" @click="goToPage(item)">
						<view class="menu-item">
							<view class="menu-icon-wrapper">
								<image class="menu-icon" :src="item.imgUrl || ''" mode="aspectFill"
									@error="onIconError($event, item)" v-if="item.imgUrl && item._imgLoaded !== false">
								</image>
								<view class="menu-icon-placeholder" :style="{ background: getColor(index) }" v-else>
									<text class="placeholder-text">{{ item.name.charAt(0) }}</text>
								</view>
							</view>
							<text class="menu-text">{{ item.name }}</text>
							<u-badge v-if="item.badge" :value="item.badge" :offset="[-5, -5]" size="mini"></u-badge>
						</view>
					</u-grid-item>
				</u-grid>
			</view>

			<!-- ========== 通知公告 ========== -->
			<view class="notice-box" v-if="hasLogin">
				<view class="section-header">
					<text class="section-title">通知公告</text>
					<text class="section-more" @click="viewAllNotices">更多</text>
				</view>

				<view class="notice-list">
					<u-notice-bar :list="noticeList.map(item => item.title)" :duration="4000" :is-circular="false"
						bgColor="#f5f7fa" color="#ff9900" mode="vertical" @click.stop="onNoticeClick"></u-notice-bar>

					<view class="notice-detail" @click="showDetail(currentNotice)">
						<view class="notice-card">
							<view class="notice-card-header">
								<text class="notice-card-title u-line-1">{{ currentNotice.title || '暂无通知' }}</text>
								<text
									class="notice-card-time">{{ currentNotice.publish_date ? vk.pubfn.timeFormat(new Date(currentNotice.publish_date), 'MM-dd') : '' }}</text>
							</view>
							<view class="notice-card-body u-line-2" v-html="currentNotice.content || '暂无内容'"></view>
						</view>
					</view>
				</view>
			</view>

			<!-- ========== 快捷入口 ========== -->
			<view class="quick-access" v-if="hasLogin">
				<view class="section-header">
					<text class="section-title">快捷入口</text>
				</view>
				<view class="quick-grid">
					<view class="quick-item" v-for="(item, index) in quickList" :key="index"
						@click="handleQuickAction(item)">
						<view class="quick-icon" :style="{ background: item.bgColor }">
							<u-icon :name="item.icon" size="32" color="#ffffff"></u-icon>
						</view>
						<text class="quick-text">{{ item.text }}</text>
					</view>
				</view>
			</view>

			<!-- ========== 公告详情弹窗 ========== -->
			<u-popup v-model="showDetailPopup" :mode="popupStyle.mode" :closeable="true" :mask-close-able="true"
				:height="popupStyle.height" :border-radius="popupStyle.border_radius" v-if="hasLogin">
				<view class="detail-popup">
					<scroll-view scroll-y class="detail-scroll">
						<view class="detail-title">{{ currentNotice.title }}</view>
						<view class="detail-meta">
							<text>发布时间：{{ vk.pubfn.timeFormat(new Date(currentNotice.publish_date), 'yyyy-MM-dd') }}</text>
							<text v-if="currentNotice.publisher_name"> 发布人：{{ currentNotice.publisher_name }}</text>
						</view>
						<view class="detail-content">
							<u-parse :html="currentNotice.content" />
						</view>
					</scroll-view>
				</view>
			</u-popup>
		</view>

		<!-- ========== 骨架屏 ========== -->
		<view v-else class="skeleton-container">
			<view class="skeleton-sticky-card">
				<view class="skeleton-status-bar"></view>
				<view class="skeleton-top-section">
					<view class="skeleton-header">
						<view class="skeleton-avatar"></view>
						<view class="skeleton-user-detail">
							<view class="skeleton-line" style="width: 200rpx;"></view>
							<view class="skeleton-line short" style="width: 140rpx;"></view>
						</view>
						<view class="skeleton-dept-tag"></view>
					</view>
					<view class="skeleton-search-bar"></view>
				</view>
				<view class="skeleton-swiper-box"></view>
			</view>

			<view class="skeleton-menu-box">
				<view class="skeleton-section-title"></view>
				<view class="skeleton-grid">
					<view class="skeleton-grid-item" v-for="i in 8" :key="i">
						<view class="skeleton-icon"></view>
						<view class="skeleton-line short" style="width: 60rpx; margin-top: 10rpx;"></view>
					</view>
				</view>
			</view>

			<view class="skeleton-notice-box">
				<view class="skeleton-section-title"></view>
				<view class="skeleton-notice-bar"></view>
				<view class="skeleton-notice-card"></view>
			</view>

			<view class="skeleton-quick-access">
				<view class="skeleton-section-title"></view>
				<view class="skeleton-quick-grid">
					<view class="skeleton-quick-item" v-for="i in 4" :key="i">
						<view class="skeleton-quick-icon"></view>
						<view class="skeleton-line short" style="width: 60rpx; margin-top: 10rpx;"></view>
					</view>
				</view>
			</view>
		</view>

		<!-- ========== 底部导航 ========== -->
		<u-tabbar :list="tabbar" :before-switch="beforeTabSwitch" icon-size="48" font-size="20" border-top hide-tab-bar
			active-color="#2D503E" inactive-color="#999" bg-color="#F8F6F1"></u-tabbar>
	</view>
</template>

<script>
	export default {
		data() {
			return {
				company_id: 'tdh',
				pageLoading: true,
				statusBarHeight: 20,
				popupStyle: {
					mode: "bottom",
					border_radius: 16,
					height: "90%"
				},
				userInfo: {},
				searchKeyword: '',
				swiperList: [],
				defaultSwiper: [{
					image: '/static/default_banner.png',
					title: '欢迎使用'
				}],
				menuList: [],
				payslipList: [],
				menuSort: [666],
				showDetailPopup: false,
				noticeList: [],
				currentNotice: {
					title: '',
					content: '',
					publish_date: ''
				},
				colorPool: ['#2979ff', '#19be6b', '#ff9900', '#e74c3c', '#9b59b6', '#1abc9c', '#e67e22', '#3498db'],
				quickList: [{
						icon: 'scan',
						text: '扫一扫',
						bgColor: '#2979ff',
						action: 'scan'
					},
					{
						icon: 'calendar',
						text: '今日考勤',
						bgColor: '#19be6b',
						action: 'attendance'
					},
					{
						icon: 'chat',
						text: '消息',
						bgColor: '#ff9900',
						action: 'message'
					},
					{
						icon: 'setting',
						text: '设置',
						bgColor: '#909399',
						action: 'setting'
					}
				],
				tabbar: [{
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
		computed: {
			departMentName() {
				return vk.getVuex('$user.employeeInfo.department_name') || '人事部';
			},
			hasLogin() {
				return !!vk.getVuex('$user.userInfo.username');
			},
			displayMenuList() {
				return this.menuList.slice(0, 8);
			}
		},
		async onLoad(options) {
			// 扫码进入时，微信会把原始链接放在 options.q 里
			if (options.q) {
				// 1. 解码获取原始链接
				const qrUrl = decodeURIComponent(options.q);
				// 2. 从链接中提取你需要的业务参数
				this.company_id = vk.myfn.getUrlParam(qrUrl, 'company_id') || 'tdh';
			}
			uni.setStorageSync('company_id', this.company_id);
			const sysInfo = uni.getSystemInfoSync();
			this.statusBarHeight = sysInfo.statusBarHeight || 20;

			this.pageLoading = true;
			this.loadUserInfo();
			await Promise.all([
				this.loadPayslipList(),
				this.loadSwiperList(),
				this.loadMenuList(),
				this.loadNoticeList()
			]);
			this.currentNotice = this.noticeList[0] || {
				title: '暂无通知',
				content: '暂无内容',
				publish_date: ''
			};
			if (this.payslipList.length > 0) {
				vk.alert(`您有${this.payslipList.length}条薪资条未签名，请及时签名维护自己正当权益！`, '温馨提示', '确定', () => {
					vk.navigateTo('/pages/payslip/index');
				});
			}
			this.pageLoading = false;

		},
		onShow() {
			this.refreshData();
			this.loadUnreadCount();
		},
		onPullDownRefresh() {
			this.refreshData();
			setTimeout(() => {
				uni.stopPullDownRefresh();
			}, 1000);
		},
		mounted() {


		},
		methods: {
			async loadPayslipList() {
				try {
					if (!this.hasLogin) return;
					const card = vk.getVuex('$user.employeeInfo.card') || '';
					const res = await vk.callFunction({
						url: 'admin/hrm/salary/sys/payslip/getDetail',
						title: '加载中...',
						data: {
							card: card,
							status: 0,
							pageSize: -1,
							pageIndex: 1
						}
					});
					if (res.code === 0) {
						this.payslipList = res.rows;
					}
				} catch (error) {
					console.error('加载轮播图失败:', error);
				}
			},
			async loadSwiperList() {
				try {
					const res = await this.vk.callFunction({
						url: 'admin/opendb-banner/pub/getList',
						data: {
							pageSize: -1,
							pageIndex: 1
						}
					});
					if (res.code === 0 && res.rows.length) {
						this.swiperList = res.rows.map(e => ({
							image: e.bannerfile,
							title: e.title || ''
						}));
					}
				} catch (error) {
					console.error('加载轮播图失败:', error);
				}
			},
			async loadMenuList() {
				try {
					const url = this.hasLogin ? 'admin/common-functions/sys/getList' :
						'admin/common-functions/pub/getList';
					const res = await this.vk.callFunction({
						url: url,
						data: {
							company_id: this.company_id,
							status: 'enabled',
							sort: this.menuSort,
							pageSize: -1,
							pageIndex: 1
						}
					});
					if (res.code === 0) {
						this.menuList = res.rows.map(item => ({
							...item,
							_imgLoaded: true
						}));
					}
				} catch (error) {
					console.error('加载常用功能失败:', error);
				}
			},
			async loadNoticeList() {
				try {
					if (!this.hasLogin) return;
					const res = await this.vk.callFunction({
						url: 'admin/opendb-notice/pub/getListTop',
						data: {
							pageSize: -1,
							pageIndex: 1
						}
					});
					if (res.code === 0) {
						this.noticeList = res.rows;
					}
				} catch (error) {
					console.error('加载通知失败:', error);
				}
			},
			async loadUnreadCount() {
				try {
					if (!this.hasLogin) return;
					const res = await this.vk.callFunction({
						url: 'admin/bpmn/notification/pub/getUnreadCount',
						data: {
							userInfo: this.userInfo,
							pageSize: -1,
							pageIndex: 1
						}
					});
					if (res.code === 0) {
						this.tabbar[1].count = res.data.count || 0;
					}
				} catch (error) {
					console.error('加载未读数量失败:', error);
				}
			},
			loadUserInfo() {
				try {
					this.userInfo = vk.getVuex('$user.userInfo') || {};
				} catch (error) {
					console.error('加载用户信息失败:', error);
				}
			},
			refreshData() {
				console.log('刷新数据');
			},
			getColor(index) {
				return this.colorPool[index % this.colorPool.length];
			},
			onIconError(event, item) {
				item._imgLoaded = false;
				this.$forceUpdate();
			},
			getGreeting() {
				const hour = new Date().getHours();
				if (hour < 9) return '早上好 ☀️';
				if (hour < 12) return '上午好 🌤';
				if (hour < 14) return '中午好 🌞';
				if (hour < 18) return '下午好 🌥';
				return '晚上好 🌙';
			},
			onSearch() {
				uni.navigateTo({
					url: '/pages/opendb-notice/index'
				});
			},
			onSwiperClick(index) {
				const item = this.swiperList[index];
				if (item?.url) {
					uni.navigateTo({
						url: item.url
					});
				}
			},
			goToPage(item) {
				if (!item.route) {
					uni.showToast({
						title: '功能开发中',
						icon: 'none'
					});
					return;
				}
				if (item.badge > 0) item.badge = 0;
				uni.navigateTo({
					url: item.route
				});
			},
			viewAllFunctions() {
				uni.navigateTo({
					url: '/pages/functions/index'
				});
			},
			viewAllNotices() {
				uni.navigateTo({
					url: '/pages/opendb-notice/index'
				});
			},
			onNoticeClick(index) {
				if (this.noticeList[index]) {
					this.currentNotice = this.noticeList[index];
				}
			},
			showDetail(item) {
				if (!item.title) return;
				this.currentNotice = {
					...item
				};
				this.showDetailPopup = true;
			},
			handleQuickAction(item) {
				switch (item.action) {
					case 'scan':
						uni.scanCode({
							success: (res) => {
								vk.alert(res, '提示', '确定');
							}
						});
						break;
					case 'attendance':
						break;
					case 'message':
						uni.switchTab({
							url: '/pages/notice/index'
						});
						break;
					case 'setting':
						uni.navigateTo({
							url: '/pages/setting/index'
						});
						break;
				}
			},
			beforeTabSwitch(index) {
				return true;
			}
		}
	};
</script>

<style lang="scss" scoped>
	/* ============================================================
   餐饮企业首页主题变量
============================================================ */
	/* ============================================================
   高端餐饮 · Fine Dining 主题变量（墨绿+哑金+象牙米）
============================================================ */
	:root {
		--color-primary: #2D503E;
		/* 主色：深墨绿，沉稳高级 */
		--color-primary-light: #E8F0EC;
		/* 浅墨绿底色，淡卡片背景 */
		--color-gold: #B89D6A;
		/* 哑金，不是亮黄金，低调不土 */
		--color-gold-light: #F6F1E8;
		/* 米金底色 */
		--color-bg: #F8F6F1;
		/* 页面背景：象牙米，替代死白 */
		--color-card: #FFFFFF;
		--color-title: #222222;
		--color-body: #555555;
		--color-placeholder: #949494;
		--color-line: #E4E1D9;
		/* 浅茶灰分割线，柔和 */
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

	/* ============================================================
   全局背景：极淡暗纹，几乎看不见，只有细腻质感
============================================================ */
	.container {
		min-height: 100vh;
		background-color: var(--color-bg);
		background-image:
			radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
			radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
		padding-bottom: 140rpx;
		box-sizing: border-box;
	}

	.hero-avatar {
		/* 给头像加一个金边，高级感 */
		border: 3rpx solid #B89D6A;
		border-radius: 12rpx;
		box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.2);
	}

	/* ============================================================
   用户信息区：简约名片质感
============================================================ */
	.header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: var(--gap-sm) 0 var(--gap-md);

		.user-info {
			display: flex;
			align-items: center;

			.user-detail {
				display: flex;
				flex-direction: column;
				margin-left: var(--gap-md);

				.user-name {
					font-size: 34rpx;
					font-weight: 600;
					color: var(--color-title);
					margin-bottom: 4rpx;
					letter-spacing: 1rpx;
				}

				.user-greeting {
					font-size: 24rpx;
					color: var(--color-body);
				}
			}
		}
	}

	/* ============================================================
   搜索栏：低饱和，墨绿描边，不抢视觉
============================================================ */
	.search-box {
		padding: var(--gap-sm) 0 20rpx;
		position: relative;
		z-index: 2;

		.search-inner {
			display: flex;
			align-items: center;
			height: 76rpx;
			background: rgba(255, 255, 255, 0.94);
			border-radius: 38rpx;
			padding: 0 var(--gap-lg) 0 var(--gap-lg);
			border: 1rpx solid var(--color-gold);
			box-shadow: 0 4rpx 12rpx rgba(45, 80, 62, 0.04);
			transition: box-shadow 0.22s ease;

			&:active {
				box-shadow: 0 6rpx 18rpx rgba(45, 80, 62, 0.08);
			}

			.search-placeholder {
				flex: 1;
				margin-left: var(--gap-sm);
				font-size: 26rpx;
				color: var(--color-placeholder);
			}
		}
	}

	.search-btn {
		padding: 10rpx 24rpx;
		background: var(--color-primary);
		color: #fff;
		font-size: 24rpx;
		font-weight: 500;
		border-radius: 30rpx;
		flex-shrink: 0;
		margin-left: var(--gap-sm);
	}

	/* ============================================================
   轮播：细金边点缀，高级海报感
============================================================ */
	.swiper-box {
		padding: 0 0 0;
		position: relative;
		z-index: 1;

		::v-deep .u-swiper {
			border-radius: var(--radius-lg) !important;
			overflow: hidden;
			box-shadow: var(--shadow-card);
			/* 重点：画框衬底，仿册页裱边 */
			background: #fff;
			padding: 12rpx;
			border: 1rpx solid var(--color-gold);

			.u-swiper-item {
				border-radius: calc(var(--radius-md) - 12rpx);
				overflow: hidden;
			}

			image {
				width: 100%;
				height: 120%;
				object-fit: cover;
			}

			.u-swiper-indicator {
				bottom: 18rpx !important;

				.u-swiper-indicator__dot {
					width: 10rpx !important;
					height: 10rpx !important;
					background-color: rgba(44, 44, 44, 0.35) !important;

					&.u-swiper-indicator__dot--active {
						background-color: var(--color-ochre) !important;
						width: 24rpx !important;
						border-radius: 6rpx !important;
					}
				}
			}
		}
	}

	/* ============================================================
   通用区块卡片：干净、留白大
============================================================ */
	.menu-box,
	.notice-box,
	.quick-access {
		background: var(--color-card);
		margin: var(--gap-lg) var(--gap-lg);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-card);
		border: 1rpx solid var(--color-line);
		overflow: hidden;
		transition: box-shadow 0.25s ease;

		&:active {
			box-shadow: var(--shadow-hover);
		}
	}

	/* 区块标题：哑金短线条，替代粗红条，精致 */
	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: var(--gap-md) var(--gap-lg) 0;

		.section-title {
			font-size: 30rpx;
			font-weight: 600;
			color: var(--color-title);
			display: flex;
			align-items: center;

			&::before {
				content: '';
				display: inline-block;
				width: 6rpx;
				height: 24rpx;
				background: var(--color-gold);
				border-radius: 3rpx;
				margin-right: 12rpx;
			}
		}

		.section-more {
			font-size: 24rpx;
			color: var(--color-body);
			padding: 6rpx 16rpx;
			border-radius: 22rpx;
			background: var(--color-gold-light);
			color: var(--color-gold);
			transition: background 0.2s;

			&:active {
				background: #F0E8D9;
			}
		}
	}

	/* ============================================================
   常用功能图标区：低饱和墨绿，克制，不鲜艳
============================================================ */
	.menu-box {
		padding-bottom: 0;

		.menu-item {
			display: flex;
			flex-direction: column;
			align-items: center;
			padding: 0 0;
			position: relative;

			.menu-icon-wrapper {
				width: 80rpx;
				height: 80rpx;
				border-radius: 20rpx;
				overflow: hidden;
				margin-bottom: var(--gap-xs);
				flex-shrink: 0;
				background: var(--color-primary-light);
				border: 1rpx solid var(--color-gold);
				transition: transform 0.2s ease;

				.menu-icon {
					width: 100%;
					height: 100%;
					display: block;
				}

				.menu-icon-placeholder {
					width: 100%;
					height: 100%;
					display: flex;
					align-items: center;
					justify-content: center;
					border-radius: 20rpx;
					background: var(--color-primary);
					color: #fff;
					font-size: 28rpx;
					font-weight: 500;
				}
			}

			.menu-text {
				font-size: 24rpx;
				color: var(--color-body);
				text-align: center;
				line-height: 1.3;
				max-width: 110rpx;
			}

			&:active .menu-icon-wrapper {
				transform: scale(0.95);
			}
		}

		::v-deep .u-grid-item {
			&::after {
				display: none;
			}
		}
	}

	/* ============================================================
   通知公告：简约，左侧墨绿细条，像宴会菜单备注栏
============================================================ */
	.notice-box {
		.notice-list {
			padding: var(--gap-lg) var(--gap-lg) var(--gap-lg);

			::v-deep .u-notice-bar {
				border-radius: var(--radius-sm);
				padding: 12rpx 20rpx;
				margin-bottom: var(--gap-md);
				background: var(--color-primary-light) !important;
				border: 1rpx solid var(--color-gold);

				.u-notice-bar__content {
					font-size: 26rpx;
					color: var(--color-body);
				}
			}

			.notice-card {
				background: #FFFEFB;
				border-radius: var(--radius-sm);
				padding: var(--gap-md);
				border: 1rpx solid var(--color-gold);
				position: relative;
				overflow: hidden;
				transition: background 0.2s;

				&::before {
					content: '';
					position: absolute;
					left: 0;
					top: 0;
					bottom: 0;
					width: 5rpx;
					background: var(--color-primary);
				}

				&:active {
					background: #F8F3E9;
				}

				.notice-card-header {
					display: flex;
					justify-content: space-between;
					align-items: center;
					margin-bottom: 6rpx;

					.notice-card-title {
						font-size: 28rpx;
						font-weight: 600;
						color: var(--color-title);
						flex: 1;
						margin-right: var(--gap-sm);
					}

					.notice-card-time {
						font-size: 24rpx;
						color: var(--color-placeholder);
						flex-shrink: 0;
					}
				}

				.notice-card-body {
					font-size: 24rpx;
					color: var(--color-body);
					line-height: 1.6;
				}
			}
		}
	}

	/* ============================================================
   快捷入口：圆形哑光，哑金边框，轻奢感
============================================================ */
	.quick-access {
		.quick-grid {
			display: flex;
			justify-content: space-around;
			padding: var(--gap-xs) var(--gap-md) var(--gap-lg);

			.quick-item {
				display: flex;
				flex-direction: column;
				align-items: center;
				min-width: 100rpx;

				.quick-icon {
					width: 80rpx;
					height: 80rpx;
					border-radius: 50%;
					display: flex;
					align-items: center;
					justify-content: center;
					margin-bottom: var(--gap-xs);
					border: 1rpx solid var(--color-gold);
					background: #fff;
					box-shadow: 0 6rpx 16rpx rgba(184, 157, 106, 0.12);
					transition: transform 0.2s ease, box-shadow 0.2s ease;

					&:active {
						transform: scale(0.93);
						box-shadow: 0 3rpx 8rpx rgba(184, 157, 106, 0.10);
					}
				}

				.quick-text {
					font-size: 24rpx;
					color: var(--color-body);
				}
			}
		}
	}

	/* ============================================================
   详情弹窗
============================================================ */
	.detail-popup {
		height: 100%;
		display: flex;
		flex-direction: column;

		.detail-scroll {
			flex: 1;
			padding: 30rpx 32rpx 40rpx;
		}

		.detail-title {
			font-size: 38rpx;
			font-weight: 600;
			color: var(--color-title);
			margin-bottom: var(--gap-md);
			line-height: 1.4;
		}

		.detail-meta {
			font-size: 26rpx;
			color: var(--color-placeholder);
			margin-bottom: var(--gap-lg);
			display: flex;
			gap: var(--gap-lg);
		}

		.detail-content {
			font-size: 30rpx;
			color: var(--color-body);
			line-height: 1.8;
		}
	}

	/* ============================================================
   响应式适配
============================================================ */
	@media (max-width: 750px) {

		.sticky-card,
		.menu-box,
		.notice-box,
		.quick-access {
			margin: 20rpx 20rpx;
		}

		.top-section,
		.swiper-box,
		.section-header {
			padding-left: 20rpx;
			padding-right: 20rpx;
		}
	}

	/* ============================================================
   骨架屏 同步高端色系
============================================================ */
	.skeleton-container {
		background: var(--color-bg);
	}

	.skeleton-sticky-card {
		margin: var(--gap-lg) var(--gap-lg);
		border-radius: var(--radius-lg);
		overflow: hidden;
		background: linear-gradient(160deg, #FFFEFB, #FDFAF4);
		box-shadow: var(--shadow-card);
		border: 1rpx solid var(--color-line);
	}

	.skeleton-status-bar {
		height: 20px;
		width: 100%;
		background: transparent;
	}

	.skeleton-top-section {
		padding: 0 var(--gap-lg);
	}

	.skeleton-header {
		display: flex;
		align-items: center;
		padding: var(--gap-lg) 0 var(--gap-md);
	}

	.skeleton-avatar {
		width: 76rpx;
		height: 76rpx;
		border-radius: 50%;
		flex-shrink: 0;
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-user-detail {
		flex: 1;
		margin-left: var(--gap-md);
	}

	.skeleton-dept-tag {
		width: 80rpx;
		height: 36rpx;
		border-radius: 30rpx;
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-search-bar {
		margin: 0 0 var(--gap-lg);
		height: 72rpx;
		border-radius: 36rpx;
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-swiper-box {
		height: 280rpx;
		border-radius: var(--radius-md);
		margin: 0 var(--gap-lg) var(--gap-lg);
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-menu-box,
	.skeleton-notice-box,
	.skeleton-quick-access {
		background: var(--color-card);
		margin: var(--gap-lg) var(--gap-lg);
		border-radius: var(--radius-lg);
		padding-bottom: var(--gap-md);
		box-shadow: var(--shadow-card);
		border: 1rpx solid var(--color-line);
	}

	.skeleton-section-title {
		height: 28rpx;
		width: 160rpx;
		border-radius: 8rpx;
		margin: var(--gap-md) var(--gap-lg) var(--gap-xs);
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-grid {
		display: flex;
		flex-wrap: wrap;
		padding: 0 10rpx;
	}

	.skeleton-grid-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 25%;
	}

	.skeleton-icon {
		width: 80rpx;
		height: 80rpx;
		border-radius: var(--radius-sm);
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-notice-bar {
		height: 56rpx;
		border-radius: var(--radius-sm);
		margin: 0 var(--gap-lg) var(--gap-md);
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-notice-card {
		height: 100rpx;
		border-radius: var(--radius-sm);
		margin: 0 var(--gap-lg);
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-quick-grid {
		display: flex;
		justify-content: space-around;
		padding: var(--gap-xs) var(--gap-md) var(--gap-lg);
	}

	.skeleton-quick-item {
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.skeleton-quick-icon {
		width: 80rpx;
		height: 80rpx;
		border-radius: 50%;
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		animation: skeleton-loading 1.4s infinite;
	}

	.skeleton-line {
		height: 24rpx;
		background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
		background-size: 200% 100%;
		border-radius: 8rpx;
		animation: skeleton-loading 1.4s infinite;
		margin-top: 10rpx;

		&.short {
			height: 20rpx;
			width: 60rpx;
		}
	}

	@keyframes skeleton-loading {
		0% {
			background-position: 200% 0;
		}

		100% {
			background-position: -200% 0;
		}
	}
</style>