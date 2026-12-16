<!-- pages/functions/index.vue -->
<template>
	<view class="functions-container">
		<!-- 搜索栏 -->
		<view class="search-bar">
			<view class="search-box">
				<u-search 
					v-model="keyword" 
					placeholder="搜索功能名称" 
					@search="handleSearch" 
					@clear="handleClear" 
					shape="round" 
					height="70" 
					:showAction="false"
				></u-search>
			</view>
		</view>

		<!-- 功能网格 -->
		<view class="function-grid" v-if="functionList.length > 0">
			<u-grid :col="4" :border="false" :gap="10">
				<u-grid-item v-for="(item, index) in functionList" :key="item._id" @click="goToPage(item)">
					<view class="grid-item">
						<view class="icon-wrapper">
							<!-- 图片图标 -->
							<image 
								class="func-icon" 
								:src="item.imgUrl || ''" 
								mode="aspectFill"
								v-if="item.imgUrl && item._imgLoaded !== false"
								@error="onIconError(item)"
							></image>
							<!-- 占位图标（首字母） -->
							<view class="icon-placeholder" :style="{ background: getColor(index) }" v-else>
								<text class="placeholder-text">{{ item.name.charAt(0) }}</text>
							</view>
						</view>
						<text class="func-name">{{ item.name }}</text>
						<u-badge v-if="item.badge" :value="item.badge" :offset="[-5, -5]" size="mini"></u-badge>
					</view>
				</u-grid-item>
			</u-grid>
		</view>

		<!-- 空状态 -->
		<u-empty v-if="!loading && functionList.length === 0" text="暂无功能" mode="list" color="#949494"></u-empty>

		<!-- 加载更多 -->
		<u-loadmore 
			v-if="functionList.length > 0" 
			:status="loadStatus" 
			:icon-type="loadIconType" 
			@loadmore="loadMore" 
			color="#949494"
		/>
	</view>
</template>

<script>
	export default {
		data() {
			return {
				menuSort: [666],
				keyword: '',          // 搜索关键词
				functionList: [],     // 功能列表
				pageIndex: 1,         // 当前页码
				pageSize: 20,         // 每页数量（功能数量一般不多，设大一点）
				total: 0,             // 总条数
				loading: false,       // 是否加载中
				loadStatus: 'loadmore', // loadmore状态
				// 颜色池（用于占位图标，已替换为高端餐饮主题色系）
				colorPool: ['#2D503E', '#B89D6A', '#4A6B58', '#8B6C37', '#6B7F72', '#A68B5B', '#3D5A4C', '#C4A878']
			}
		},
		computed: {
			loadIconType() {
				return this.loadStatus === 'loading' ? 'flower' : 'arrow-down'
			},
			// 判断是否登录
			hasLogin() {
				return !!vk.getVuex('$user.userInfo.username')
			}
		},
		onLoad() {
			this.getFunctionList(true)
		},
		// 上拉加载更多
		onReachBottom() {
			if (this.loadStatus === 'loadmore' && this.functionList.length < this.total) {
				this.loadMore()
			}
		},
		methods: {
			// -------- 获取功能列表 --------
			async getFunctionList(reset = false) {
				if (reset) {
					this.pageIndex = 1
					this.functionList = []
					this.total = 0
					this.loadStatus = 'loadmore'
				}
				if (this.loading) return
				this.loading = true
				this.loadStatus = 'loading'

				try {
					// 根据登录状态选择不同的数据源
					const url ='admin/common-functions/sys/getList';						
					
					const res = await vk.callFunction({
						url: url,
						title: '加载中...',
						data: {
							status: 'enabled',          // 只获取启用的功能
							sort: this.menuSort,
							name: this.keyword || '',   // 按名称模糊搜索
							pageIndex: this.pageIndex,
							pageSize: this.pageSize
						}
					})

					if (res.code === 0) {
						const { rows, total } = res
						// 初始化图片加载状态
						const processedRows = rows.map(item => ({
							...item,
							_imgLoaded: true
						}))
						if (this.pageIndex === 1) {
							this.functionList = processedRows
						} else {
							this.functionList = [...this.functionList, ...processedRows]
						}
						this.total = total
						// 更新加载更多状态
						if (this.functionList.length >= total) {
							this.loadStatus = 'nomore'
						} else {
							this.loadStatus = 'loadmore'
						}
					} else {
						uni.showToast({
							title: res.message || '查询失败',
							icon: 'none'
						})
						this.loadStatus = 'loadmore'
					}
				} catch (e) {
					console.error('获取功能列表失败', e)
					uni.showToast({
						title: '网络错误，请稍后重试',
						icon: 'none'
					})
					this.loadStatus = 'loadmore'
				} finally {
					this.loading = false
				}
			},

			// -------- 搜索和清空 --------
			handleSearch() {
				this.getFunctionList(true)
			},
			handleClear() {
				this.keyword = ''
				this.getFunctionList(true)
			},

			// -------- 加载更多 --------
			loadMore() {
				if (this.loadStatus === 'nomore' || this.loading) return
				this.pageIndex++
				this.getFunctionList(false)
			},

			// -------- 图标颜色（占位用） --------
			getColor(index) {
				return this.colorPool[index % this.colorPool.length]
			},

			// -------- 图标加载失败处理 --------
			onIconError(item) {
				item._imgLoaded = false
				this.$forceUpdate()
			},

			// -------- 点击功能项跳转 --------
			goToPage(item) {
				if (!item.route) {
					uni.showToast({
						title: '功能开发中',
						icon: 'none'
					})
					return
				}
				// 如果有徽标，点击后清除（可选）
				if (item.badge > 0) {
					item.badge = 0
				}
				uni.navigateTo({
					url: item.route
				})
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

	.functions-container {
		min-height: 100vh;
		background-color: var(--color-bg);
		background-image:
			radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
			radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
		padding-bottom: 30rpx;

		/* 搜索栏：去掉白底，利用外层包裹法 */
		.search-bar {
			padding: var(--gap-lg) var(--gap-lg) var(--gap-md);
			background-color: transparent;

			.search-box {
				border-radius: 38rpx !important;
				border: 1rpx solid var(--color-gold) !important;
				background: transparent;
				overflow: hidden;
				
				::v-deep .u-search {
					background: transparent !important;
					padding: 0 !important;
					margin: 0 !important;
				}
				::v-deep .u-search__content {
					background: transparent !important;
					border: none !important;
				}
				::v-deep .u-search__content__input {
					background: transparent !important;
					font-size: 26rpx !important;
					color: var(--color-title) !important;
				}
				::v-deep .u-search__content__icon {
					color: var(--color-placeholder) !important;
				}
			}
		}

		/* 功能网格卡片 */
		.function-grid {
			background: var(--color-card);
			margin: 0 var(--gap-lg);
			border-radius: var(--radius-lg);
			padding: var(--gap-lg) 0 var(--gap-md);
			box-shadow: var(--shadow-card);
			border: 1rpx solid var(--color-line);
			overflow: hidden;

			.grid-item {
				display: flex;
				flex-direction: column;
				align-items: center;
				padding: var(--gap-sm) 0;
				position: relative;

				.icon-wrapper {
					width: 90rpx;
					height: 90rpx;
					border-radius: var(--radius-md);
					overflow: hidden;
					margin-bottom: var(--gap-sm);
					flex-shrink: 0;
					background: var(--color-primary-light);
					border: 1rpx solid var(--color-gold);
					box-shadow: 0 4rpx 12rpx rgba(45, 80, 62, 0.06);

					.func-icon {
						width: 100%;
						height: 100%;
						display: block;
					}

					.icon-placeholder {
						width: 100%;
						height: 100%;
						display: flex;
						align-items: center;
						justify-content: center;
						border-radius: var(--radius-md);

						.placeholder-text {
							font-size: 36rpx;
							font-weight: 600;
							color: #ffffff;
						}
					}
				}

				.func-name {
					font-size: 24rpx;
					color: var(--color-body);
					text-align: center;
					line-height: 1.3;
					max-width: 110rpx;
					word-break: break-all;
				}

				&:active .icon-wrapper {
					transform: scale(0.94);
					transition: transform 0.15s;
				}
			}

			::v-deep .u-grid-item {
				&::after {
					display: none;
				}
			}
		}

		// 空状态间距
		.u-empty {
			margin-top: 120rpx;
		}
	}
</style>