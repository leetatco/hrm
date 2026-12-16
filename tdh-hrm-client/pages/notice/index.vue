<template>
	<view class="container">
		<!-- ========== 自定义顶部标题栏 ========== -->
		<view class="custom-nav">
			<!-- 状态栏占位（对齐胶囊） -->
			<view class="status-bar" :style="{ height: statusBarHeight + 'px' }"></view>
			<!-- 标题 -->
			<view class="nav-title">消息</view>
		</view>

		<!-- 搜索和筛选区域 -->
		<view class="filter-section">
			<!-- 搜索框 -->
			<view class="search-box">
				<u-search placeholder="搜索通知内容" v-model="searchKeyword" shape="round" :showAction="false" height="76"
					@search="handleSearch" @clear="handleClearSearch"></u-search>
			</view>

			<!-- 筛选标签和操作按钮 -->
			<view class="filter-row">
				<view class="filter-tags-container">
					<view class="filter-tags">
						<u-tag v-for="tag in filterTags" :key="tag.value" :text="tag.label" size="default"
							:plain="activeFilter !== tag.value" @click="changeFilter(tag.value)" class="filter-tag"
							:class="activeFilter === tag.value ? 'tag-active' : 'tag-inactive'"></u-tag>
					</view>
				</view>

				<view class="action-buttons">
					<u-button size="mini" shape="circle" :disabled="unreadCount === 0" @click="markAllAsRead"
						class="mark-all-btn">
						<u-icon name="checkmark-circle" size="16" color="#ffffff" v-if="unreadCount > 0"></u-icon>
						<text class="btn-text">全部已读</text>
					</u-button>
				</view>
			</view>
		</view>

		<!-- 通知列表 -->
		<scroll-view class="notice-list" scroll-y :refresher-enabled="true" :refresher-triggered="refreshing"
			@refresherrefresh="onRefresh" @scrolltolower="loadMore">
			<!-- 下拉刷新 -->
			<u-refresh slot="refresher" :refresher-triggered="refreshing" @refresh="onRefresh"></u-refresh>

			<!-- 空状态 -->
			<view v-if="loading && notices.length === 0" class="empty-state loading">
				<u-loading-icon size="36" text="加载中..." color="#B89D6A"></u-loading-icon>
			</view>

			<view v-else-if="!loading && notices.length === 0" class="empty-state">
				<u-empty mode="data" icon="http://cdn.uviewui.com/uview/empty/data.png" text="暂无通知">					
				</u-empty>
			</view>

			<!-- 通知列表 -->
			<view v-else class="notice-items">
				<view v-for="(item, index) in notices" :key="item._id || index" class="notice-item"
					:class="{ unread: item.status === 'unread' }" @click="viewNoticeDetail(item)">
					<!-- 左侧状态标识 -->
					<view class="notice-status">
						<view v-if="item.status === 'unread'" class="unread-dot"></view>
						<u-icon v-else name="checkmark-circle-fill" size="20" color="#2D503E"></u-icon>
					</view>

					<!-- 通知内容 -->
					<view class="notice-content">
						<view class="notice-header">
							<text class="notice-title">{{ item.title || '无标题' }}</text>
							<view class="notice-badges">
								<u-tag v-if="item.type && getTypeText(item.type)" :text="getTypeText(item.type)"
									size="mini" shape="circle" :plain="true" class="type-tag"></u-tag>
								<view v-if="item.priority === 'high'" class="priority-badge">
									<text>紧急</text>
								</view>
							</view>
						</view>

						<view class="notice-body">
							<text class="notice-text">{{ getShortContent(item.content) }}</text>
						</view>

						<view class="notice-footer">
							<view class="notice-time">
								<u-icon name="clock" size="12" color="#949494"></u-icon>
								<text class="time-text">{{ formatTime(item.create_time) }}</text>
							</view>

							<view v-if="item.sender" class="notice-sender">
								<text class="sender-text">发送者：{{ item.sender }}</text>
							</view>
						</view>

						<!-- 操作按钮 -->
						<view v-if="item.status === 'unread'" class="notice-actions">
							<u-button size="mini" shape="circle" plain @click.stop="markAsRead(item)"
								class="action-btn">
								标记已读
							</u-button>

							<u-button v-if="item.data && item.data.application_id" size="mini" shape="circle" plain
								@click.stop="handleApplication(item.data.application_id)"
								class="action-btn action-btn-success">
								处理申请
							</u-button>
						</view>
					</view>
				</view>
			</view>

			<!-- 加载更多 -->
			<view v-if="hasMore" class="load-more">
				<u-loadmore :status="loadmoreStatus" color="#949494" />
			</view>

			<view v-else-if="notices.length > 0" class="no-more">
				<text class="no-more-text">没有更多通知了</text>
			</view>
		</scroll-view>

		<!-- 底部导航栏 -->
		<view class="bottom-tabbar">
			<u-tabbar :list="tabbar" :before-switch="beforeTabSwitch" icon-size="48" font-size="20" border-top
				active-color="#B89D6A" inactive-color="#999" bg-color="#F8F6F1"></u-tabbar>
		</view>

		<!-- 加载动画 -->
		<u-loading-page :loading="pageLoading" bgColor="#F8F6F1"></u-loading-page>
	</view>
</template>
<script>
	export default {
		data() {
			return {
				statusBarHeight: 20, // 状态栏高度
				pageTitle: '系统通知',
				pageLoading: false,
				loading: false,
				refreshing: false,

				// 搜索和筛选
				searchKeyword: '',
				activeFilter: 'unread',
				filterTags: [{
						label: '未读',
						value: 'unread'
					},
					{
						label: '已读',
						value: 'read'
					},
					{
						label: '全部',
						value: 'all'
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
				loadmoreStatus: 'loadmore',

				// 错误信息
				errorMessage: '',
				// 底部导航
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

		onLoad(options) {
			const sysInfo = uni.getSystemInfoSync();
			this.statusBarHeight = sysInfo.statusBarHeight || 20;
			if (options.filter) {
				this.activeFilter = options.filter;
			}

			if (this.activeFilter === 'unread') {
				this.pageTitle = '未读通知';
			} else if (this.activeFilter === 'read') {
				this.pageTitle = '已读通知';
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
				uni.navigateBack();
			},

			beforeTabSwitch(index) {
				return true;
			},

			handleSearch(value) {
				if (!value) {
					uni.showToast({
						title: '请输入搜索内容',
						icon: 'none'
					});
					return;
				}

				this.searchKeyword = value;
				this.refreshData();
			},

			handleClearSearch() {
				this.searchKeyword = '';
				this.refreshData();
			},

			changeFilter(filter) {
				if (this.activeFilter === filter) return;

				this.activeFilter = filter;
				this.pageTitle = this.getPageTitleByFilter(filter);
				this.refreshData();
			},

			getPageTitleByFilter(filter) {
				const map = {
					'unread': '未读通知',
					'read': '已读通知',
					'all': '全部通知'
				};
				return map[filter] || '系统通知';
			},

			getTypeText(type) {
				const map = {
					'system': '',
					'announce': '公告',
					'remind': '提醒',
					'task_assigned': '新任务',
					'task_resubmitted': '新重新提交任务',
					'process_end': '流程结束',
					'approve': '同意',
					'reject': '驳回',
					'return': '退回',
					'transfer': '转办',
					'add_sign': '加签',
					'add_sign_complete': '加签完成',
					'confirm': '确认',
					'resubmit': '重新提交',
					'withdraw': '撤回',
					'create': '创建',
					'complete': '完成'
				};
				return map[type] !== undefined ? map[type] : type;
			},

			getShortContent(content) {
				if (!content) return '无内容';
				if (content.length > 60) {
					return content.substring(0, 60) + '...';
				}
				return content;
			},

			formatTime(timestamp) {
				if (!timestamp) return '未知时间';

				try {
					const date = new Date(timestamp);
					const now = new Date();
					const diff = now - date;
					const dayDiff = Math.floor(diff / (24 * 60 * 60 * 1000));

					if (dayDiff === 0) {
						return date.getHours().toString().padStart(2, '0') + ':' +
							date.getMinutes().toString().padStart(2, '0');
					} else if (dayDiff === 1) {
						return '昨天';
					} else if (dayDiff < 7) {
						return dayDiff + '天前';
					} else {
						return date.getFullYear() + '-' +
							(date.getMonth() + 1).toString().padStart(2, '0') + '-' +
							date.getDate().toString().padStart(2, '0');
					}
				} catch (error) {
					return '时间错误';
				}
			},

			buildRequestParams(isRefresh = false) {
				const params = {
					pageIndex: isRefresh ? 1 : this.pagination.pageIndex,
					pageSize: this.pagination.pageSize,
					userInfo: this.vk.getVuex('$user.userInfo')
				};

				if (this.activeFilter !== 'all') {
					params.status = this.activeFilter;
				}

				if (this.searchKeyword) {
					params.title = this.searchKeyword;
					params.content = this.searchKeyword;
				}

				return params;
			},

			async loadNotices(isRefresh = false) {
				if (this.loading && !isRefresh) return;

				this.loading = true;
				this.loadmoreStatus = 'loading';

				try {
					const params = this.buildRequestParams(isRefresh);

					const res = await this.vk.callFunction({
						url: 'admin/bpmn/notification/pub/getList',
						title: '加载中...',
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
						this.loadmoreStatus = this.hasMore ? 'loadmore' : 'nomore';

						await this.loadUnreadCount();
					} else {
						uni.showToast({
							title: res.msg || '加载失败',
							icon: 'none'
						});
					}
				} catch (error) {
					console.error('加载通知失败:', error);
					uni.showToast({
						title: '加载失败，请重试',
						icon: 'none'
					});
				} finally {
					this.loading = false;
					this.refreshing = false;
					uni.stopPullDownRefresh();
				}
			},

			async loadUnreadCount() {
				try {
					const res = await this.vk.callFunction({
						url: 'admin/bpmn/notification/pub/getUnreadCount',
						data: {
							userInfo: this.vk.getVuex('$user.userInfo')
						}
					});

					if (res.code === 0) {
						this.unreadCount = res.data.count || 0;
						this.tabbar[1].count = res.data.count || 0;
					}
				} catch (error) {
					console.error('加载未读数量失败:', error);
				}
			},

			viewNoticeDetail(item) {
				if (item.status === 'unread') {
					this.markAsRead(item);
				}

				if (item.data && item.data.application_id) {
					this.handleApplication(item.data.application_id);
					return;
				}

				uni.showModal({
					title: item.title || '通知详情',
					content: item.content || '无内容',
					showCancel: false,
					confirmText: '知道了'
				});
			},

			async markAsRead(item) {
				if (item.status === 'read') return;

				try {
					const res = await this.vk.callFunction({
						url: 'admin/bpmn/notification/pub/markAsRead',
						title: '处理中...',
						data: {
							notification_id: item._id,
							userInfo: this.vk.getVuex('$user.userInfo')
						}
					});

					if (res.code === 0) {
						item.status = 'read';
						this.unreadCount = Math.max(0, this.unreadCount - 1);

						uni.showToast({
							title: '已标记为已读',
							icon: 'success'
						});
					} else {
						uni.showToast({
							title: res.msg || '操作失败',
							icon: 'none'
						});
					}
				} catch (error) {
					console.error('标记为已读失败:', error);
					uni.showToast({
						title: '操作失败',
						icon: 'none'
					});
				}
			},

			async markAllAsRead() {
				if (this.unreadCount === 0) {
					uni.showToast({
						title: '暂无未读通知',
						icon: 'none'
					});
					return;
				}

				uni.showModal({
					title: '提示',
					content: `确定要将所有未读通知标记为已读吗？`,
					success: async (res) => {
						if (res.confirm) {
							try {
								const result = await this.vk.callFunction({
									url: 'admin/bpmn/notification/pub/markAllAsRead',
									title: '处理中...',
									data: {
										userInfo: this.vk.getVuex('$user.userInfo')
									}
								});

								if (result.code === 0) {
									this.notices.forEach(item => {
										if (item.status === 'unread') {
											item.status = 'read';
										}
									});
									this.unreadCount = 0;

									uni.showToast({
										title: '全部标记为已读成功',
										icon: 'success'
									});
								} else {
									uni.showToast({
										title: result.msg || '操作失败',
										icon: 'none'
									});
								}
							} catch (error) {
								console.error('全部标记为已读失败:', error);
								uni.showToast({
									title: '操作失败',
									icon: 'none'
								});
							}
						}
					}
				});
			},

			handleApplication(applicationId) {
				uni.navigateTo({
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
				if (this.loading || !this.hasMore) return;

				this.pagination.pageIndex++;
				this.loadNotices();
			}
		}
	};
</script>

<style lang="scss" scoped>
	/* ============================================================
   高端餐饮 · Fine Dining 主题变量（墨绿+哑金+象牙米）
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

	.container {
		min-height: 100vh;
		background-color: var(--color-bg);
		background-image:
			radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
			radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
		padding-bottom: 140rpx;
		box-sizing: border-box;
	}

	/* ============================================================
   筛选区域
============================================================ */
	.filter-section {
		margin: var(--gap-lg) var(--gap-lg) 0;
		padding: var(--gap-lg);
		border-radius: var(--radius-lg);
		background: linear-gradient(160deg, #FFFEFB 0%, #FDFAF4 100%);
		border: 1rpx solid var(--color-line);
		box-shadow: var(--shadow-card);
		position: relative;
		overflow: hidden;
	}

	/* ============================================================
   搜索框：强力覆盖 u-search 默认样式
============================================================ */
	.search-box {
		margin-bottom: var(--gap-md);
		position: relative;
		z-index: 1;
		border-radius: 38rpx !important;					
		border: 1rpx solid var(--color-gold) !important;
	}

	/* ============================================================
   筛选行：标签 + 操作按钮
============================================================ */
	.filter-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: nowrap;
		white-space: nowrap;
		width: 100%;
		position: relative;
		z-index: 1;

		.filter-tags-container {
			flex: 1;
			overflow: hidden;
			min-width: 0;
		}

		.filter-tags {
			display: flex;
			flex-wrap: nowrap;
			white-space: nowrap;
			overflow-x: auto;
			padding-bottom: 4rpx;

			&::-webkit-scrollbar {
				display: none;
			}

			.filter-tag {
				flex-shrink: 0;
				margin-right: var(--gap-md);

				&:last-child {
					margin-right: 0;
				}

				/* 强力覆盖 u-tag 内部组件样式 */
				::v-deep .u-tag {
					padding: 8rpx 28rpx !important;
					border-radius: 30rpx !important;
					white-space: nowrap !important;
					font-size: 24rpx !important;
					transition: all 0.2s !important;
					border: 1rpx solid transparent !important;
					background-color: transparent !important;
					color: inherit !important;
					line-height: 1 !important;
				}

				/* 选中态：墨绿 */
				&.tag-active ::v-deep .u-tag {
					background: var(--color-primary) !important;
					color: #ffffff !important;
					border-color: var(--color-primary) !important;
					box-shadow: 0 4rpx 12rpx rgba(45, 80, 62, 0.20) !important;
				}

				/* 未选中态：米金 */
				&.tag-inactive ::v-deep .u-tag {
					background: var(--color-gold-light) !important;
					color: var(--color-gold) !important;
					border-color: var(--color-line) !important;
					box-shadow: none !important;
				}
			}
		}

		.action-buttons {
			flex-shrink: 0;
			margin-left: var(--gap-md);
			min-width: 140rpx;

			.mark-all-btn {
				::v-deep .u-button {
					height: 56rpx !important;
					font-size: 22rpx !important;
					padding: 0 22rpx !important;
					white-space: nowrap !important;
					border-radius: 28rpx !important;
					background: var(--color-primary) !important;
					color: #fff !important;
					border-color: var(--color-primary) !important;
					box-shadow: 0 4rpx 12rpx rgba(45, 80, 62, 0.25) !important;
					transition: all 0.2s !important;
					display: flex !important;
					align-items: center !important;
					justify-content: center !important;

					&[disabled] {
						background: #c8d0cb !important;
						color: #fff !important;
						border-color: #c8d0cb !important;
						opacity: 0.6 !important;
						box-shadow: none !important;
					}
				}

				.btn-text {
					margin-left: 8rpx;
				}
			}
		}
	}

	/* ============================================================
   通知列表
============================================================ */
	.notice-list {
		height: calc(100vh - 340rpx);
	}

	.empty-state {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		height: 400rpx;

		&.loading {
			height: 600rpx;
		}

		.empty-tips {
			margin-top: 30rpx;
			font-size: 26rpx;
			color: var(--color-placeholder);
			text-align: center;
		}
	}

	.notice-items {
		padding: var(--gap-lg);
	}

	/* ============================================================
   通知卡片
============================================================ */
	.notice-item {
		display: flex;
		background: var(--color-card);
		border-radius: var(--radius-md);
		padding: var(--gap-lg);
		margin-bottom: var(--gap-md);
		box-shadow: var(--shadow-card);
		border: 1rpx solid var(--color-line);
		transition: all 0.22s ease;

		&:active {
			background: #FFFEFB;
			transform: translateY(2rpx);
			box-shadow: var(--shadow-hover);
		}

		&.unread {
			background: linear-gradient(135deg, #FFFEFB 0%, #F6F9F7 100%);
			position: relative;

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

			&:active {
				background: linear-gradient(135deg, #F8F6F1 0%, #EFF5F1 100%);
			}
		}

		.notice-status {
			margin-right: var(--gap-md);
			display: flex;
			align-items: flex-start;
			padding-top: 6rpx;

			.unread-dot {
				width: 18rpx;
				height: 18rpx;
				border-radius: 50%;
				background: var(--color-primary);
				box-shadow: 0 0 0 4rpx rgba(45, 80, 62, 0.12);
			}
		}

		.notice-content {
			flex: 1;

			.notice-header {
				display: flex;
				justify-content: space-between;
				align-items: flex-start;
				margin-bottom: var(--gap-sm);

				.notice-title {
					flex: 1;
					font-size: 30rpx;
					font-weight: 600;
					color: var(--color-title);
					line-height: 1.4;
					margin-right: var(--gap-md);
					letter-spacing: 0.5rpx;
				}

				.notice-badges {
					display: flex;
					flex-wrap: wrap;
					gap: 10rpx;
					align-items: center;

					.type-tag {
						::v-deep .u-tag {
							background: var(--color-gold-light) !important;
							color: var(--color-gold) !important;
							border: 1rpx solid var(--color-gold) !important;
							font-size: 20rpx !important;
							border-radius: 20rpx !important;
							padding: 4rpx 14rpx !important;
						}
					}

					.priority-badge {
						background: #e74c3c;
						color: #fff;
						font-size: 20rpx;
						padding: 4rpx 12rpx;
						border-radius: 12rpx;
						box-shadow: 0 2rpx 8rpx rgba(231, 76, 60, 0.25);
					}
				}
			}

			.notice-body {
				margin-bottom: var(--gap-md);

				.notice-text {
					font-size: 26rpx;
					color: var(--color-body);
					line-height: 1.6;
				}
			}

			.notice-footer {
				display: flex;
				justify-content: space-between;
				align-items: center;
				margin-bottom: var(--gap-sm);

				.notice-time {
					display: flex;
					align-items: center;

					.time-text {
						margin-left: 8rpx;
						font-size: 24rpx;
						color: var(--color-placeholder);
					}
				}

				.notice-sender {
					.sender-text {
						font-size: 24rpx;
						color: var(--color-placeholder);
					}
				}
			}

			.notice-actions {
				display: flex;
				gap: var(--gap-md);

				.action-btn {
					::v-deep .u-button {
						padding: 0 24rpx !important;
						height: 50rpx !important;
						line-height: 50rpx !important;
						border-radius: 25rpx !important;
						background: var(--color-primary-light) !important;
						color: var(--color-primary) !important;
						border: 1rpx solid var(--color-gold) !important;
						font-size: 24rpx !important;

						&:active {
							background: #dce8e1 !important;
						}
					}
				}

				.action-btn-success {
					::v-deep .u-button {
						background: var(--color-gold-light) !important;
						color: var(--color-gold) !important;
						border-color: var(--color-gold) !important;

						&:active {
							background: #F0E8D9 !important;
						}
					}
				}
			}
		}
	}

	.load-more,
	.no-more {
		padding: var(--gap-lg) 0;
		text-align: center;

		.no-more-text {
			font-size: 26rpx;
			color: var(--color-placeholder);
		}
	}

	.bottom-tabbar {
		position: fixed;
		bottom: 0;
		left: 0;
		right: 0;
		z-index: 999;
	}

	/* ============================================================
   响应式适配
============================================================ */
	@media (max-width: 750px) {
		.filter-section {
			margin: 20rpx 20rpx 0;
			padding: 20rpx 24rpx;

			.filter-row {
				.filter-tags {
					overflow-x: auto;

					.filter-tag {
						margin-right: 15rpx;
					}
				}

				.action-buttons {
					margin-left: 15rpx;
					min-width: 130rpx;

					.mark-all-btn {
						::v-deep .u-button {
							padding: 0 15rpx !important;
							font-size: 22rpx !important;
						}
					}
				}
			}
		}

		.notice-items {
			padding: 20rpx 24rpx;
		}

		.notice-item {
			padding: 22rpx 20rpx;

			.notice-content {
				.notice-header {
					flex-direction: column;
					align-items: flex-start;

					.notice-title {
						margin-right: 0;
						margin-bottom: 10rpx;
					}
				}

				.notice-footer {
					flex-direction: column;
					align-items: flex-start;
					gap: 10rpx;
				}
			}
		}
	}

	/* ============================================================
   自定义顶部导航：状态栏 + 标题
============================================================ */
	.custom-nav {
		width: 100%;
		background-color: var(--color-bg);
		/* 确保吸顶或固定在顶部 */
		position: relative;
		z-index: 99;

		.status-bar {
			width: 100%;
			background: transparent;
		}

		.nav-title {
			text-align: center;
			font-size: 34rpx;
			font-weight: 600;
			color: var(--color-title);
			line-height: 88rpx;
			/* 导航栏高度 */
			letter-spacing: 2rpx;
		}
	}

	/* 调整筛选区域的顶部间距，避免距离导航栏太近 */
	.filter-section {
		margin: var(--gap-sm) var(--gap-lg) 0;
		/* 原来是 var(--gap-lg) var(--gap-lg) 0 */
		/* 如果发现 margin-top 还不够，可以改成 var(--gap-md) 或 var(--gap-lg) */
		/* ...保留原来的 padding 等属性 */
	}
</style>