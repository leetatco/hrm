<template>
	<view class="notice-list-container">
		<!-- 顶部状态栏占位 -->
		<view class="status-bar" :style="{ height: statusBarHeight + 'px' }"></view>

		<!-- 顶部操作区（主页按钮 + 搜索框） -->
		<view class="top-action-row">
			<!-- 返回主页按钮 -->
			<view class="back-home-btn" @click="goHome">
				<u-icon name="home" size="36" color="#2D503E"></u-icon>
			</view>

			<!-- 搜索框 -->
			<view class="search-box">
				<u-search v-model="keyword" placeholder="请输入公告标题" @search="handleSearch" @clear="handleClear"
					shape="round" height="70" :showAction="false"></u-search>
			</view>
		</view>

		<!-- 公告列表（卡片式） -->
		<view class="notice-list" v-if="noticeList.length > 0">
			<view v-for="item in noticeList" :key="item._id" class="notice-card" @click="showDetail(item)">
				<view class="notice-card-title">
					<text class="title-text">{{ item.title }}</text>
					<u-icon name="arrow-right" size="16" color="#B89D6A"></u-icon>
				</view>
				<view class="notice-card-meta">
					<text class="meta-date">{{ formatDate(item.publish_date) }}</text>
					<text v-if="item.publisher_name" class="meta-publisher">发布人：{{ item.publisher_name }}</text>
				</view>
			</view>
		</view>

		<!-- 空状态 -->
		<u-empty v-if="!loading && noticeList.length === 0" text="暂无公告" mode="list" color="#949494"></u-empty>

		<!-- 加载更多 -->
		<u-loadmore v-if="noticeList.length > 0" :status="loadStatus" :icon-type="loadIconType" @loadmore="loadMore"
			class="load-more" color="#949494" />

		<!-- 公告详情弹窗 -->
		<u-popup v-model="showDetailPopup" mode="bottom" :closeable="true" :mask-close-able="true" width="100%"
			height="90%" border-radius="16" bgColor="#F8F6F1">
			<view class="detail-popup">
				<scroll-view scroll-y class="detail-scroll">
					<view class="detail-title">{{ currentNotice.title }}</view>
					<view class="detail-meta">
						<text>发布时间：{{ formatDate(currentNotice.publish_date) }}</text>
						<text v-if="currentNotice.publisher_name" class="meta-publisher"> 发布人：{{ currentNotice.publisher_name }}</text>
					</view>
					<view class="detail-content">
						<!-- 使用 u-parse 组件展示富文本内容 -->
						<u-parse :html="currentNotice.content" />
					</view>
				</scroll-view>
			</view>
		</u-popup>
	</view>
</template>

<script>
	export default {
		data() {
			return {
				statusBarHeight: 20, // 状态栏高度
				keyword: '', // 搜索关键词
				noticeList: [], // 公告列表数据
				pageIndex: 1, // 当前页码
				pageSize: 10, // 每页数量
				total: 0, // 总条数
				loading: false, // 是否加载中
				loadStatus: 'loadmore', // loadmore状态: loadmore, loading, nomore
				showDetailPopup: false, // 详情弹窗显示状态
				currentNotice: { // 当前查看的公告详情
					title: '',
					publish_date: null,
					content: '',
					publisher_name: ''
				}
			}
		},
		computed: {
			loadIconType() {
				return this.loadStatus === 'loading' ? 'flower' : 'arrow-down'
			}
		},
		onLoad() {
			this.getStatusBarHeight();
			this.getNoticeList(true);
		},
		// 上拉加载更多
		onReachBottom() {
			if (this.loadStatus === 'loadmore' && this.noticeList.length < this.total) {
				this.loadMore()
			}
		},
		methods: {
			// 获取状态栏高度
			getStatusBarHeight() {
				try {
					const sysInfo = uni.getSystemInfoSync();
					this.statusBarHeight = sysInfo.statusBarHeight || 20;
				} catch (e) {
					console.error('获取状态栏高度失败:', e);
					this.statusBarHeight = 20;
				}
			},
			// 回到主页
			goHome() {
				uni.switchTab({
					url: '/pages/index/index'
				});
			},
			// 格式化日期
			formatDate(date) {
				if (!date) return '未知时间'
				const d = new Date(date)
				const year = d.getFullYear()
				const month = (d.getMonth() + 1).toString().padStart(2, '0')
				const day = d.getDate().toString().padStart(2, '0')
				return `${year}-${month}-${day}`
			},
			// 获取公告列表（支持分页和模糊搜索）
			async getNoticeList(reset = false) {
				if (reset) {
					this.pageIndex = 1
					this.noticeList = []
					this.total = 0
					this.loadStatus = 'loadmore'
				}
				if (this.loading) return
				this.loading = true
				this.loadStatus = 'loading'

				try {
					let res = await vk.callFunction({
						url: 'admin/opendb-notice/pub/getListIndex',
						title: '请求中...',
						data: {
							title: this.keyword || '',
							pageIndex: this.pageIndex,
							pageSize: this.pageSize
						},
					});

					if (res.code === 0) {
						const {
							rows,
							total
						} = res
						if (this.pageIndex === 1) {
							this.noticeList = rows
						} else {
							this.noticeList = [...this.noticeList, ...rows]
						}
						this.total = total
						// 更新加载更多状态
						if (this.noticeList.length >= total) {
							this.loadStatus = 'nomore'
						} else {
							this.loadStatus = 'loadmore'
						}

					} else {
						uni.showToast({
							title: res.result?.message || '查询失败',
							icon: 'none'
						})
					}
				} catch (e) {
					console.error('获取公告列表失败', e)
					uni.showToast({
						title: '网络错误，请稍后重试',
						icon: 'none'
					})
					this.loadStatus = 'loadmore'
				} finally {
					this.loading = false
				}
			},
			// 搜索
			handleSearch() {
				this.getNoticeList(true)
			},
			// 清空搜索
			handleClear() {
				this.keyword = ''
				this.getNoticeList(true)
			},
			// 加载更多
			loadMore() {
				if (this.loadStatus === 'nomore' || this.loading) return
				this.pageIndex++
				this.getNoticeList(false)
			},
			// 显示公告详情弹窗
			showDetail(item) {
				this.currentNotice = {
					...item
				}
				this.showDetailPopup = true
			}
		}
	}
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

.notice-list-container {
	min-height: 100vh;
	background-color: var(--color-bg);
	background-image:
		radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
		radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
	padding-bottom: 40rpx;
	box-sizing: border-box;
}

/* ============================================================
   顶部操作区（主页按钮 + 搜索框同行 Flex 布局）
============================================================ */
.top-action-row {
	display: flex;
	align-items: center;
	padding: var(--gap-lg);
	padding-right: 220rpx; /* 右侧留白，完美避开微信胶囊按钮 */
	gap: var(--gap-md);
}

/* 返回主页按钮 */
.back-home-btn {
	flex-shrink: 0;
	width: 64rpx;
	height: 64rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	background: rgba(255, 254, 251, 0.92);
	border: 1rpx solid var(--color-gold);
	border-radius: 50%;
	box-shadow: 0 4rpx 12rpx rgba(45, 80, 62, 0.08);
	transition: all 0.2s;
	backdrop-filter: blur(8rpx);
	-webkit-backdrop-filter: blur(8rpx);

	&:active {
		transform: scale(0.92);
		background: rgba(255, 255, 255, 0.96);
		box-shadow: 0 2rpx 8rpx rgba(45, 80, 62, 0.12);
	}
}

/* 搜索框：按公司要求的最简样式 */
.search-box {
	flex: 1; /* 撑满剩余空间 */
	position: relative;
	z-index: 1;
	border-radius: 38rpx !important;					
	border: 1rpx solid var(--color-gold) !important;
}

/* ============================================================
   公告卡片列表
============================================================ */
.notice-list {
	padding: 0 var(--gap-lg) var(--gap-lg);
}

.notice-card {
	background: var(--color-card);
	border-radius: var(--radius-md);
	padding: var(--gap-lg);
	margin-bottom: var(--gap-md);
	box-shadow: var(--shadow-card);
	border: 1rpx solid var(--color-line);
	transition: all 0.22s ease;
	position: relative;
	overflow: hidden;

	&:active {
		background: #FFFEFB;
		transform: translateY(2rpx);
		box-shadow: var(--shadow-hover);
	}

	/* 左侧墨绿装饰条 */
	&::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		width: 5rpx;
		background: var(--color-primary);
		border-radius: 5rpx 0 0 5rpx;
	}

	.notice-card-title {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: var(--gap-sm);

		.title-text {
			flex: 1;
			font-size: 30rpx;
			font-weight: 600;
			color: var(--color-title);
			line-height: 1.4;
			margin-right: var(--gap-md);
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}

	.notice-card-meta {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 24rpx;
		color: var(--color-placeholder);

		.meta-publisher {
			margin-left: 20rpx;
		}
	}
}

/* 空状态与加载 */
.u-empty {
	margin-top: 100rpx;
}

.load-more {
	margin-top: 20rpx;
}

/* ============================================================
   详情弹窗
============================================================ */
.detail-popup {
	height: 100%;
	display: flex;
	flex-direction: column;
	background-color: var(--color-bg);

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
	.top-action-row {
		padding: 20rpx;
		padding-right: 200rpx; /* 如果机型较窄，这里也可以微调 */
		gap: 16rpx;
	}
	
	.back-home-btn {
		width: 56rpx;
		height: 56rpx;
	}

	.notice-list {
		padding: 0 20rpx 20rpx;
	}

	.notice-card {
		padding: 22rpx 20rpx;
	}
}
</style>