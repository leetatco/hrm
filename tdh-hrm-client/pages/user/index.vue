<template>
	<view class="page">
		<!-- 状态栏占位（抛弃自带白底组件） -->
		<view class="status-bar" :style="{ height: statusBarHeight + 'px' }"></view>

		<!-- 用户信息卡片 -->
		<view class="user-card" :class="{ 'not-login': !hasLogin }">
			<view class="card-content" @click="bindLogin">
				<view class="avatar-section">
					<u-avatar :src="hasLogin && userInfo.avatar ? userInfo.avatar : '/static/txl/ico_logo_@3x.png'"
						size="120" mode="aspectFill" shape="circle"></u-avatar>
				</view>
				<view class="user-detail">
					<text class="user-name">
						{{ hasLogin ? (userInfo.nickname || '未设置昵称') : '点击登录/注册' }}
					</text>
					<text v-if="hasLogin" class="user-account">
						{{ userInfo.username || userInfo.mobile || '未绑定账号' }}
					</text>
					<text v-if="hasLogin && userInfo.position" class="user-position">
						{{ userInfo.position }}
					</text>
				</view>
				<!-- 登录箭头提示 -->
				<view v-if="!hasLogin" class="login-arrow">
					<u-icon name="arrow-right" color="#B89D6A" size="36"></u-icon>
				</view>
			</view>

			<!-- 用户数据统计 -->
			<view class="user-status" v-if="hasLogin">
				<view class="status-item" @click="handleFunction({action:'attendance'})">
					<text class="status-value">{{ userInfo.attendance || 0 }}</text>
					<text class="status-label">{{ new Date().getMonth()+1 }}月考勤</text>
				</view>
				<view class="status-divider"></view>
				<view class="status-item" @click="handleFunction({action:'approval'})">
					<text class="status-value">{{ userInfo.tasks || 0 }}</text>
					<text class="status-label">待办任务</text>
				</view>
				<view class="status-divider"></view>
				<view class="status-item" @click="handleFunction({action:'notice'})">
					<text class="status-value">{{ userInfo.notices || 0 }}</text>
					<text class="status-label">未读通知</text>
				</view>
			</view>
		</view>

		<!-- 功能列表 -->
		<view class="function-section">
			<view class="section-header">
				<text class="section-title">我的功能</text>
			</view>

			<view class="function-grid">
				<view class="grid-item" v-for="(item, index) in functionList" :key="index"
					@click="handleFunction(item)">
					<view class="item-icon" :style="{ background: item.bgColor }">
						<u-icon :name="item.icon" size="45" color="#ffffff"></u-icon>
					</view>
					<text class="item-text">{{ item.text }}</text>
				</view>
			</view>
		</view>

		<!-- 账户设置 -->
		<view class="account-section">
			<view class="section-header">
				<text class="section-title">账户设置</text>
			</view>

			<view class="account-list">
				<!-- 个人资料 -->
				<view class="account-item" @click="goto('setting')">
					<view class="item-left">
						<view class="item-icon-wrapper" style="background: linear-gradient(135deg, #2D503E, #4A6B58);">
							<u-icon name="account" size="40" color="#ffffff"></u-icon>
						</view>
						<text class="item-title">个人资料</text>
					</view>
					<view class="item-right">
						<text class="item-desc" v-if="profileUncompleted">待完善</text>
						<u-icon name="arrow-right" color="#B89D6A" size="20"></u-icon>
					</view>
				</view>
				<!-- 消息通知 -->
				<view class="account-item" @click="goto('notification')">
					<view class="item-left">
						<view class="item-icon-wrapper" style="background: linear-gradient(135deg, #B89D6A, #D4B982);">
							<u-icon name="bell" size="40" color="#ffffff"></u-icon>
						</view>
						<text class="item-title">消息通知</text>
					</view>
					<view class="item-right">
						<u-badge v-if="unreadNotifications > 0" :value="unreadNotifications" type="error"
							size="mini"></u-badge>
						<u-icon name="arrow-right" color="#B89D6A" size="20"></u-icon>
					</view>
				</view>

				<!-- 我的客服 -->
				<view class="account-item">
					<button class="feedback-btn" open-type="contact" @click.stop="tofeedback">
						<view class="item-left">
							<view class="item-icon-wrapper"
								style="background: linear-gradient(135deg, #8B9A91, #A9B6AE);">
								<u-icon name="chat" size="40" color="#ffffff"></u-icon>
							</view>
							<text class="item-title">我的客服</text>
						</view>
						<u-icon name="arrow-right" color="#B89D6A" size="20"></u-icon>
					</button>
				</view>

				<!-- 解除微信绑定 -->
				<view class="account-item" @click="goto('unbindWeixin')" v-if="$hasRole('admin')">
					<view class="item-left">
						<view class="item-icon-wrapper" style="background: linear-gradient(135deg, #2D503E, #B89D6A);">
							<u-icon name="lock-open" size="40" color="#ffffff"></u-icon>
						</view>
						<text class="item-title">解除绑定</text>
					</view>
					<u-icon name="arrow-right" color="#B89D6A" size="20"></u-icon>
				</view>

				<!-- 关于我们 -->
				<view class="account-item" @click="goto('about')">
					<view class="item-left">
						<view class="item-icon-wrapper" style="background: linear-gradient(135deg, #949494, #B0B0B0);">
							<u-icon name="info-circle" size="40" color="#ffffff"></u-icon>
						</view>
						<text class="item-title">关于我们</text>
					</view>
					<u-icon name="arrow-right" color="#B89D6A" size="20"></u-icon>
				</view>
			</view>
		</view>

		<!-- ========== 公告详情弹窗 ========== -->
		<u-popup v-model="showDetailPopup" :mode="popupStyle.mode" :closeable="true" :mask-close-able="true"
			:height="popupStyle.height" :border-radius="popupStyle.border_radius" bgColor="#F8F6F1">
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

		<!-- 底部导航栏 -->
		<u-tabbar :list="tabbar" :before-switch="beforeTabSwitch" icon-size="48" font-size="20" border-top
			active-color="#B89D6A" inactive-color="#999" bg-color="#F8F6F1" hide-tab-bar></u-tabbar>
	</view>
</template>

<script>
	export default {
		data() {
			return {
				statusBarHeight: 20, // 状态栏高度
				popupStyle: {
					mode: "bottom",
					border_radius: 16,
					height: "90%"
				},
				functionList: [{
						icon: 'order',
						text: '我的任务',
						bgColor: 'linear-gradient(135deg, #2D503E, #4A6B58)',
						action: 'approval',
						badge: 3
					},
					{
						icon: 'calendar',
						text: '考勤记录',
						bgColor: 'linear-gradient(135deg, #B89D6A, #D4B982)',
						action: 'attendance'
					},
					{
						icon: 'file-text',
						text: '公文管理',
						bgColor: 'linear-gradient(135deg, #4A6B58, #2D503E)',
						action: 'document'
					},
					{
						icon: 'setting',
						text: '系统设置',
						bgColor: 'linear-gradient(135deg, #949494, #B0B0B0)',
						action: 'setting'
					}
				],
				showDetailPopup: false,
				currentNotice: {},
				userInfo: {},
				appVersion: '1.0.0',
				unreadNotifications: 0,
				profileUncompleted: false,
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
			}
		},
		computed: {
			hasLogin() {
				return !!vk.getVuex('$user.userInfo.username');
			},
			currentYear() {
				return new Date().getFullYear();
			}
		},
		onLoad() {
			const sysInfo = uni.getSystemInfoSync();
			this.statusBarHeight = sysInfo.statusBarHeight || 20;
			this.getAppVersion();
		},
		onShow() {
			this.loadUnreadCount();
			this.loadUnApproveCount();
			this.loadAttendCount();
			this.updateUserInfo();
			this.updateNotifications();
			this.loadNoticeList();
		},
		methods: {
			async loadNoticeList() {
				try {
					const res = await vk.callFunction({
						url: 'admin/opendb-notice/pub/getListType',
						data: {
							type: 'about',
							status: 'published'
						}
					});
					if (res.code === 0 && res.total > 0) {
						this.currentNotice = res.rows[0];
					}
				} catch (error) {
					console.error('加载公告失败:', error);
				}
			},
			showDetail() {
				this.showDetailPopup = true;
			},
			async loadUnreadCount() {
				try {
					const res = await vk.callFunction({
						url: 'admin/bpmn/notification/pub/getUnreadCount',
						data: {
							userInfo: vk.getVuex('$user.userInfo')
						}
					});
					if (res.code === 0) {
						this.tabbar[1].count = res.data.count || 0;
						this.userInfo.notices = this.tabbar[1].count;
					}
				} catch (error) {
					console.error('加载未读数量失败:', error);
				}
			},
			async loadUnApproveCount() {
				try {
					const res = await vk.callFunction({
						url: 'admin/bpmn/task/sys/getList',
						data: {
							formData: {
								status: "pending"
							}
						}
					});
					if (res.code === 0) {
						this.userInfo.tasks = res.total;
					}
				} catch (error) {
					console.error('加载待办任务失败:', error);
				}
			},
			async loadAttendCount() {
				try {
					const res = await vk.callFunction({
						url: 'admin/hrm/clockin/pub/getListDays',
						data: {
							userInfo: vk.getVuex('$user.userInfo')
						}
					});
					if (res.code === 0) {
						this.userInfo.attendance = res.totalDays;
					}
				} catch (error) {
					console.error('加载考勤天数失败:', error);
				}
			},
			beforeTabSwitch(index) {
				return true;
			},
			updateUserInfo() {
				if (this.hasLogin) {
					this.userInfo = vk.getVuex('$user.userInfo') || {};
					this.checkProfileCompletion();
				} else {
					this.userInfo = {};
				}
			},
			checkProfileCompletion() {
				const requiredFields = ['avatar', 'nickname'];
				this.profileUncompleted = requiredFields.some(field => {
					const value = this.userInfo[field];
					return !value || value.trim() === '';
				});
			},
			getAppVersion() {},
			updateNotifications() {},
			bindLogin() {
				if (!this.hasLogin) {
					vk.navigateToLogin();
				} else {
					this.goto('setting');
				}
			},
			async goto(value) {
				if (!this.hasLogin && value !== 'about') {
					vk.navigateToLogin();
					return;
				}
				if (value === 'about') {
					this.showDetail();
					return;
				}
				if (value === 'unbindWeixin') {
					await this.unbindWeixin();
					return;
				}
				const routes = {
					'setting': '/pages/setting/index',
					'notification': '/pages/notice/index',
					'about': '/pages/about/index'
				};
				if (routes[value]) {
					vk.navigateTo(routes[value]);
				}
			},
			async unbindWeixin() {
				try {
					await vk.userCenter.unbindWeixin();
					uni.clearStorageSync();
					vk.alert('解除绑定微信成功', '提示', '确定', () => {
						vk.navigateToLogin();
					});
				} catch (e) {
					console.log('解除绑定微信失败:', e);
					uni.clearStorageSync();
					vk.navigateToLogin();
				}
			},
			handleFunction(item) {
				if (!this.hasLogin) {
					vk.navigateToLogin();
					return;
				}
				const actionMap = {
					'approval': '/pages/workflow/application-form/list',
					'document': '/pages/opendb-notice/index',
					'attendance': '/pages/clockin/index',
					'notice': '/pages/notice/index',
					'setting': '/pages/setting/index'
				};
				if (actionMap[item.action]) {
					vk.navigateTo({
						url: actionMap[item.action]
					});
				}
			},
			tofeedback(e) {
				console.log('打开客服反馈');
			},
			logout() {
				uni.showModal({
					title: '提示',
					content: '确定要退出登录吗？',
					confirmColor: '#ff4444',
					success: (res) => {
						if (res.confirm) {
							vk.userCenter.logout();
							setTimeout(() => {
								uni.showToast({
									title: '已退出登录',
									icon: 'success'
								});
								this.userInfo = {};
								this.$forceUpdate();
							}, 300);
						}
					}
				});
			}
		}
	}
</script>

<style lang="scss" scoped>
	/* ============================================================
	   高端餐饮 · Fine Dining 主题变量
	============================================================ */
	:root {
		--color-primary: #2D503E;
		/* 主色：深墨绿 */
		--color-primary-light: #E8F0EC;
		/* 浅墨绿底色 */
		--color-gold: #B89D6A;
		/* 哑金 */
		--color-gold-light: #F6F1E8;
		/* 米金底色 */
		--color-bg: #F8F6F1;
		/* 象牙米背景 */
		--color-card: #FFFFFF;
		--color-title: #222222;
		--color-body: #555555;
		--color-placeholder: #949494;
		--color-line: #E4E1D9;
		/* 浅茶灰分割线 */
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

	.page {
		min-height: 100vh;
		background-color: var(--color-bg);
		background-image:
			radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
			radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
		padding-bottom: 120rpx;

		/* 新增：在这里加上顶部内边距，给胶囊留出空间 */
		padding-top: 88rpx;

		box-sizing: border-box;
	}

	/* 如果你保留下方的 .status-bar 占位，把它高度变小或者直接删掉 */
	.status-bar {
		width: 100%;
		background: transparent;
	}

	/* ============================================================
	   用户卡片：质感哑光，去除多彩渐变，改为高级墨绿
	============================================================ */
	.user-card {
		background: linear-gradient(145deg, #FFFEFB 0%, #FDFAF4 100%);
		border: 1rpx solid var(--color-gold);
		border-radius: var(--radius-lg);
		margin: var(--gap-lg) var(--gap-lg);
		padding: 40rpx 32rpx 32rpx;
		position: relative;
		overflow: hidden;
		box-shadow: var(--shadow-card);

		/* 未登录时用极浅的米色 */
		&.not-login {
			background: linear-gradient(145deg, #F8F6F1 0%, #F2EFE9 100%);
		}

		/* 删除了原来的光晕，改用细腻的哑金边框线 */
		&::before,
		&::after {
			display: none;
		}

		.card-content {
			display: flex;
			align-items: center;
			position: relative;
			z-index: 1;
		}

		.avatar-section {
			flex-shrink: 0;
			margin-right: 24rpx;

			::v-deep .u-avatar {
				border: 4rpx solid var(--color-gold-light);
				box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.05);
			}
		}

		.user-detail {
			flex: 1;
			display: flex;
			flex-direction: column;

			.user-name {
				font-size: 34rpx;
				font-weight: 600;
				color: var(--color-title);
				margin-bottom: 4rpx;
				line-height: 1.3;
			}

			.user-account {
				font-size: 26rpx;
				color: var(--color-body);
				margin-bottom: 2rpx;
			}

			.user-position {
				font-size: 24rpx;
				color: var(--color-gold);
			}
		}

		.login-arrow {
			flex-shrink: 0;
			margin-left: 12rpx;
			animation: arrowPulse 1.8s ease-in-out infinite;
		}

		@keyframes arrowPulse {

			0%,
			100% {
				transform: translateX(0);
				opacity: 0.7;
			}

			50% {
				transform: translateX(8rpx);
				opacity: 1;
			}
		}

		.user-status {
			display: flex;
			align-items: center;
			justify-content: space-around;
			margin-top: 32rpx;
			padding-top: 28rpx;
			border-top: 1rpx solid var(--color-line);
			position: relative;
			z-index: 1;

			.status-item {
				display: flex;
				flex-direction: column;
				align-items: center;
				flex: 1;
				padding: 6rpx 0;
				border-radius: var(--radius-sm);
				transition: background 0.2s;

				&:active {
					background: rgba(45, 80, 62, 0.04);
				}

				.status-value {
					font-size: 32rpx;
					font-weight: 700;
					color: var(--color-primary);
					margin-bottom: 4rpx;
				}

				.status-label {
					font-size: 22rpx;
					color: var(--color-body);
				}
			}

			.status-divider {
				width: 1rpx;
				height: 44rpx;
				background: var(--color-line);
				flex-shrink: 0;
			}
		}
	}

	/* ============================================================
	   功能区块 & 账户设置：统一为干净的米色卡片
	============================================================ */
	.function-section,
	.account-section {
		background: var(--color-card);
		border-radius: var(--radius-lg);
		margin: 0 var(--gap-lg) var(--gap-lg);
		border: 1rpx solid var(--color-line);
		box-shadow: var(--shadow-card);
		overflow: hidden;
		padding: 0 32rpx;
	}

	/* 区块标题 */
	.section-header {
		.section-title {
			display: flex;
			align-items: center;
			font-size: 28rpx;
			font-weight: 600;
			color: var(--color-title);
			padding: 32rpx 0 24rpx;
			border-bottom: 1rpx solid var(--color-line);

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
	}

	/* ============================================================
	   我的功能
	   ============================================================ */
	.function-section {
		padding: 0 32rpx 16rpx;

		.function-grid {
			display: flex;
			justify-content: space-around;
			padding: 20rpx 0 12rpx;

			.grid-item {
				display: flex;
				flex-direction: column;
				align-items: center;
				position: relative;
				padding: 12rpx 16rpx;
				border-radius: 16rpx;
				transition: all 0.2s;
				min-width: 100rpx;

				&:active {
					background: rgba(45, 80, 62, 0.04);
					transform: scale(0.96);
				}

				.item-icon {
					width: 80rpx;
					height: 80rpx;
					border-radius: 20rpx;
					display: flex;
					align-items: center;
					justify-content: center;
					margin-bottom: 16rpx;
					box-shadow: 0 6rpx 16rpx rgba(45, 80, 62, 0.10);
					border: 1rpx solid var(--color-gold);
					transition: transform 0.2s;
				}

				&:active .item-icon {
					transform: scale(0.92);
				}

				.item-text {
					font-size: 28rpx;
					color: var(--color-body);
					font-weight: 500;
					text-align: center;
				}
			}
		}
	}

	/* ============================================================
	   账户设置
	   ============================================================ */
	.account-section {
		padding: 0 32rpx 4rpx;

		.account-list {
			.account-item {
				display: flex;
				align-items: center;
				justify-content: space-between;
				height: 100rpx;
				border-bottom: 1rpx solid var(--color-line);
				transition: all 0.2s;

				&:last-child {
					border-bottom: none;
				}

				&:active {
					background: rgba(45, 80, 62, 0.04);
				}

				.item-left {
					display: flex;
					align-items: center;
					flex: 1;

					.item-icon-wrapper {
						width: 44rpx;
						height: 44rpx;
						border-radius: 12rpx;
						display: flex;
						align-items: center;
						justify-content: center;
						margin-right: 24rpx;
						box-shadow: 0 4rpx 12rpx rgba(45, 80, 62, 0.15);
						flex-shrink: 0;
					}

					.item-title {
						font-size: 32rpx;
						color: var(--color-title);
						font-weight: 400;
					}
				}

				.item-right {
					display: flex;
					align-items: center;
					flex-shrink: 0;

					.item-desc {
						font-size: 24rpx;
						color: var(--color-gold);
						margin-right: 10rpx;
					}
				}

				.feedback-btn {
					width: 100%;
					height: 100%;
					display: flex;
					align-items: center;
					justify-content: space-between;
					background: transparent;
					border: none;
					padding: 0;
					margin: 0;
					line-height: normal;
					font-size: inherit;
					color: inherit;
					position: relative;

					&::after {
						display: none;
					}
				}
			}
		}
	}

	/* ============================================================
	   公告详情弹窗
	   ============================================================ */
	.detail-popup {
		height: 100%;
		display: flex;
		flex-direction: column;
		background-color: var(--color-bg);
		/* 米色底 */

		.detail-scroll {
			flex: 1;
			padding: 40rpx 32rpx;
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
			padding-bottom: var(--gap-md);
			border-bottom: 1rpx solid var(--color-line);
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

		.user-card,
		.function-section,
		.account-section {
			margin-left: 20rpx;
			margin-right: 20rpx;
		}

		.user-card {
			padding: 32rpx 24rpx 24rpx;
		}

		.function-section,
		.account-section {
			padding-left: 24rpx;
			padding-right: 24rpx;
		}

		.function-section .function-grid .grid-item .item-text {
			font-size: 26rpx;
		}

		.account-section .account-list .account-item .item-left .item-title {
			font-size: 28rpx;
		}

		.section-header .section-title {
			font-size: 26rpx;
			padding: 28rpx 0 20rpx;
		}
	}

	@media (max-width: 400px) {
		.user-card {
			padding: 24rpx 18rpx 18rpx;
		}

		.function-section .function-grid .grid-item {
			min-width: 60rpx;

			.item-icon {
				width: 64rpx;
				height: 64rpx;
			}

			.item-text {
				font-size: 24rpx;
			}
		}

		.account-section .account-list .account-item {
			height: 88rpx;
		}
	}
</style>