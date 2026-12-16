<template>
	<scroll-view class="unsign-list" scroll-y :refresher-enabled="true" :refresher-triggered="refreshing"
		@refresherrefresh="onRefresh">
		<!-- uView 自定义下拉刷新组件 -->
		<u-refresh slot="refresher" :refresher-triggered="refreshing" @refresh="onRefresh" color="#B89D6A"></u-refresh>
		
		<!-- 加载状态 -->
		<view v-if="loading" class="status-text">
			<u-loading-icon mode="circle" text="加载中..." color="#B89D6A"></u-loading-icon>
		</view>
		
		<!-- 空状态 -->
		<view v-else-if="list.length === 0" class="empty-state">
			<u-empty text="暂无待签薪资" mode="list" color="#949494"></u-empty>
		</view>
		
		<!-- 列表 -->
		<view v-else class="list">
			<view v-for="item in list" :key="item._id" class="item" @click="goSign(item)">
				<view class="item-left">
					<text class="ym">{{ formatDate(item.attendance_ym) }}</text>
					<text class="name">{{ item.employee_name }}</text>
				</view>
				<view class="sign-badge">
					<text>待签名</text>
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
				refreshing: false,
			};
		},
		onShow() {
			this.loadData();
		},
		methods: {
			async loadData(fromRefresh = false) {
				if (this.loading) return;
				this.loading = true;
				if (fromRefresh) {
					this.refreshing = true;
				}
				try {
					const card = vk.getVuex('$user.employeeInfo.card') || '';
					if (!card) {
						uni.showToast({
							title: '未获取到员工信息',
							icon: 'none'
						});
						return;
					}

					const res = await vk.callFunction({
						url: 'admin/hrm/salary/sys/payslip/getDetail',
						title: '加载中...',
						data: {
							card: card,
							status: 0,
						},
					});

					if (res.code === 0) {
						this.list = res.rows || [];
					} else {
						uni.showToast({
							title: res.msg || '查询失败',
							icon: 'none'
						});
					}
				} catch (e) {
					uni.showToast({
						title: '网络异常',
						icon: 'none'
					});
					console.error(e);
				} finally {
					this.loading = false;
					if (fromRefresh) {
						this.refreshing = false;
					}
				}
			},
			onRefresh() {
				if (this.loading) return;
				this.loadData(true);
			},
			goSign(item) {
				uni.navigateTo({
					url: `/pages/payslip/sign?_id=${item._id}&attendance_ym=${item.attendance_ym}`,
				});
			},
			formatDate(val) {
				if (!val) return '';
				const d = new Date(val);
				return `${d.getFullYear()}年${String(d.getMonth() + 1).padStart(2, '0')}月`;
			},
		},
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

	/* 加载中文字 */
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
	   列表区域
	============================================================ */
	.list {
		.item {
			background: var(--color-card);
			padding: 32rpx 40rpx;
			margin-bottom: var(--gap-md);
			border-radius: var(--radius-md);
			display: flex;
			justify-content: space-between;
			align-items: center;
			box-shadow: var(--shadow-card);
			border: 1rpx solid var(--color-line);
			transition: all 0.22s ease;

			&:active {
				background: #FFFEFB;
				transform: translateY(2rpx);
				box-shadow: var(--shadow-hover);
			}

			.item-left {
				display: flex;
				flex-direction: column;
				gap: var(--gap-xs);

				.ym {
					font-size: 34rpx;
					font-weight: 600;
					color: var(--color-title);
					letter-spacing: 0.5rpx;
				}

				.name {
					color: var(--color-body);
					font-size: 26rpx;
				}
			}

			.sign-badge {
				background: var(--color-primary-light);
				color: var(--color-primary);
				border: 1rpx solid var(--color-gold);
				padding: 8rpx 24rpx;
				border-radius: 30rpx;
				font-size: 24rpx;
				font-weight: 500;
				display: flex;
				align-items: center;
				justify-content: center;
			}
		}
	}
</style>