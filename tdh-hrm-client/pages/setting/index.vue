<template>
	<view class="page">
		<view class="account-management">
			<!-- 用户头像设置 -->
			<view class="list-section">
				<view class="list-title">个人信息</view>
				<view class="avatar-item" @click="chooseAndUploadFile">
					<text class="item-label">更改头像</text>
					<view class="item-right">
						<u-avatar
							:src="vk.getVuex('$user.userInfo').avatar?vk.getVuex('$user.userInfo').avatar:defaultAvatar"
							size="80" mode="aspectFill" shape="circle"></u-avatar>
						<u-icon name="arrow-right" color="#B89D6A" size="24"></u-icon>
					</view>
				</view>
			</view>

			<!-- 账号安全 -->
			<view class="list-section">
				<view class="list-title">账号安全</view>

				<view class="list-item" @click="goto">
					<view class="item-left">
						<view class="icon-wrapper" style="background: var(--color-primary-light); border: 1rpx solid var(--color-gold);">
							<u-icon name="lock" size="36" color="#2D503E"></u-icon>
						</view>
						<text class="item-label">修改密码</text>
					</view>
					<u-icon name="arrow-right" color="#B89D6A" size="24"></u-icon>
				</view>
			</view>

			<!-- 账号操作 -->
			<view class="list-section">
				<view class="list-title">账号操作</view>

				<view class="list-item" @click="bindLogout">
					<view class="item-left">
						<view class="icon-wrapper" style="background: var(--color-primary-light); border: 1rpx solid var(--color-gold);">
							<u-icon name="account" size="36" color="#2D503E"></u-icon>
						</view>
						<text class="item-label">切换账号</text>
					</view>
					<u-icon name="arrow-right" color="#B89D6A" size="24"></u-icon>
				</view>
			</view>

			<!-- 用户信息展示 -->
			<view class="user-info-section" v-if="vk.getVuex('$user.userInfo').username">
				<view class="info-title">当前账号信息</view>

				<view class="info-item">
					<text class="info-label">用户名</text>
					<text class="info-value">{{ vk.getVuex('$user.userInfo').username }}</text>
				</view>

				<view class="info-item" v-if="vk.getVuex('$user.userInfo').nickname">
					<text class="info-label">昵称</text>
					<text class="info-value">{{ vk.getVuex('$user.userInfo').nickname }}</text>
				</view>

				<view class="info-item" v-if="vk.getVuex('$user.userInfo').mobile">
					<text class="info-label">手机号</text>
					<text class="info-value">{{ vk.getVuex('$user.userInfo').mobile }}</text>
				</view>

				<view class="info-item">
					<text class="info-label">用户ID</text>
					<text class="info-value uid">{{ vk.getVuex('$user.userInfo')._id }}</text>
				</view>
			</view>
		</view>

		<!-- 头像裁剪组件 -->
		<u-modal v-if="showCropModal" v-model="showCropModal" :show-cancel-button="true" :show-confirm-button="true"
			confirm-text="确认上传" cancel-text="取消" @confirm="confirmCrop" @cancel="cancelCrop" title="裁剪头像"
			bgColor="#F8F6F1" confirmColor="#2D503E" cancelColor="#949494">
			<view class="crop-container">
				<image :src="tempAvatarPath" mode="aspectFit" style="width: 100%; height: 400rpx;"></image>
				<view class="crop-tips">
					<text>请确保头像在裁剪框内，我们将自动裁剪为正方形</text>
				</view>
			</view>
		</u-modal>

		<!-- 加载中 -->
		<u-loading-page :loading="isUploading" loading-text="头像上传中..." color="#B89D6A" bgColor="#F8F6F1"></u-loading-page>
	</view>
</template>

<script>
	let vk = uni.vk;
	export default {
		data() {
			return {
				defaultAvatar: '/static/txl/ico_logo_@3x.png',
				tempAvatarPath: '', // 临时头像路径，用于裁剪预览
				showCropModal: false,
				isUploading: false,
				uploadTask: null,
				uid: ''
			}
		},
		onLoad(e) {
			this.uid = vk.getVuex('$user.userInfo')._id;
		},
		onUnload() {
			// 页面卸载时取消上传任务
			if (this.uploadTask) {
				this.uploadTask.abort();
			}
		},
		methods: {
			// 导航返回
			navBack() {
				uni.navigateBack();
			},

			// 退出登录/切换账号
			bindLogout() {
				uni.showModal({
					title: '提示',
					content: '确定要切换账号吗？',
					success: (res) => {
						if (res.confirm) {
							vk.userCenter.logout({
								success: (data) => {
									vk.navigateToLogin();
								},
								fail: (err) => {
									console.error('退出登录失败:', err);
									uni.showToast({
										title: '切换失败，请重试',
										icon: 'none'
									});
								}
							});
						}
					}
				});
			},

			// 跳转到修改密码页面
			goto() {
				vk.navigateTo('../pwd/update-password');
			},

			// 选择图片
			async chooseAndUploadFile() {
				try {
					const res = await new Promise((resolve, reject) => {
						uni.chooseImage({
							count: 1,
							sizeType: ['compressed'],
							sourceType: ['album', 'camera'],
							success: resolve,
							fail: reject
						});
					});

					if (res.tempFilePaths && res.tempFilePaths[0]) {
						this.tempAvatarPath = res.tempFilePaths[0];
						this.showCropModal = true;
					}
				} catch (error) {
					console.error('选择图片失败:', error);
					uni.showToast({
						title: '选择图片失败',
						icon: 'none'
					});
				}
			},

			// 确认裁剪并上传
			async confirmCrop() {
				if (!this.tempAvatarPath) {
					uni.showToast({
						title: '请先选择图片',
						icon: 'none'
					});
					return;
				}

				this.showCropModal = false;
				this.isUploading = true;

				try {
					// 构建云存储路径
					const timestamp = Date.now();
					const random = Math.floor(Math.random() * 10000);
					const cloudPath = `public/avatar/${this.uid}_${timestamp}_${random}.jpg`;

					// 1. 获取上传参数
					const uploadOptionsRes = await vk.callFunction({
						url: 'common/pub/getUploadFileOptions/index',
						data: {
							cloudPath: cloudPath
						}
					});					

					if (uploadOptionsRes.code !== 0) {
						throw new Error(uploadOptionsRes.msg || '获取上传参数失败');
					}

					const uploadOptions = uploadOptionsRes.rows;				
						

					// 2. 使用 uni.uploadFile 上传到七牛云
					const uploadResult = await new Promise((resolve, reject) => {
						const uploadTask = uni.uploadFile({
							...uploadOptions.uploadFileOptions,
							filePath: this.tempAvatarPath,
							name: 'file',
							success: (res) => {
								if (res.statusCode === 200) {									
									resolve(res);
								} else {											
									reject(new Error(`上传失败: ${res.statusCode}`));
								}
							},
							fail: reject
						});
						// 保存上传任务，以便在页面卸载时取消
						this.uploadTask = uploadTask;
					});
					// 3. 构建文件访问URL
					const avatarUrl = `https://tdhstorage.cntdh.net/${cloudPath}`;					

					// 4. 更新用户头像
					await this.submitForm(avatarUrl, cloudPath);

				} catch (error) {
					console.error('上传头像失败:', error);
					uni.showToast({
						title: '上传失败，请重试' + error.toString(),
						icon: 'none'
					});
				} finally {
					this.isUploading = false;
					this.uploadTask = null;
					this.tempAvatarPath = '';
				}
			},

			// 取消裁剪
			cancelCrop() {
				this.showCropModal = false;
				this.tempAvatarPath = '';
			},

			// 提交表单更新头像
			async submitForm(avatarUrl, cloudPath) {
				try {
					// 获取旧头像地址，用于删除
					const oldAvatar = vk.getVuex('$user.userInfo').avatar;

					const userInfo = vk.getVuex('$user.userInfo');
					const updateData = {
						...userInfo,
						avatar: avatarUrl
					};

					const result = await vk.userCenter.updateUser({
						data: updateData
					});

					if (result) {
						uni.showToast({
							title: '头像更新成功',
							icon: 'success'
						});

						// 删除旧头像（如果有且不是默认头像）
						if (oldAvatar && oldAvatar !== this.defaultAvatar && oldAvatar.includes(
							'tdhstorage.cntdh.net')) {
							try {
								// 从URL中提取cloudPath
								const urlParts = oldAvatar.split('/');
								const oldCloudPath = urlParts.slice(3).join('/');

								if (oldCloudPath) {
									await vk.callFunction({
										url: 'common/pub/deleteFile/index',
										data: {
											fileList: [oldCloudPath]
										}
									});
								}
							} catch (deleteError) {
								console.error('删除旧头像失败:', deleteError);
								// 删除失败不影响主流程
							}
						}
					}
				} catch (error) {
					console.error('更新头像失败:', error);
					uni.showToast({
						title: '更新失败，请重试',
						icon: 'none'
					});
				}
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

	.page {
		min-height: 100vh;
		background-color: var(--color-bg);
		background-image:
			radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
			radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
		padding-bottom: 120rpx;
		box-sizing: border-box;
	}

	.account-management {
		padding: var(--gap-lg);
	}

	/* ============================================================
	   统一卡片样式
	============================================================ */
	.list-section,
	.user-info-section {
		background: var(--color-card);
		border-radius: var(--radius-lg);
		margin-bottom: var(--gap-lg);
		padding: 0 32rpx;
		border: 1rpx solid var(--color-line);
		box-shadow: var(--shadow-card);
		overflow: hidden;
	}

	.list-title {
		font-size: 28rpx;
		font-weight: 600;
		color: var(--color-title);
		padding: 32rpx 0 24rpx;
		border-bottom: 1rpx solid var(--color-line);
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

	/* ============================================================
	   列表项样式
	============================================================ */
	.avatar-item,
	.list-item {
		height: 120rpx;
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1rpx solid var(--color-line);

		&:last-child {
			border-bottom: none;
		}

		.item-label {
			font-size: 32rpx;
			color: var(--color-title);
		}

		.item-right {
			display: flex;
			align-items: center;

			::v-deep .u-avatar {
				margin-right: 24rpx;
				border: 2rpx solid var(--color-gold-light);
			}
		}
	}

	.list-item {
		height: 100rpx;
		transition: background 0.2s;

		&:active {
			background: rgba(45, 80, 62, 0.04);
		}

		.item-left {
			display: flex;
			align-items: center;

			.icon-wrapper {
				width: 56rpx;
				height: 56rpx;
				border-radius: 12rpx;
				display: flex;
				align-items: center;
				justify-content: center;
				margin-right: 20rpx;
			}

			.item-label {
				font-size: 32rpx;
				color: var(--color-title);
			}
		}
	}

	/* ============================================================
	   用户信息展示
	============================================================ */
	.user-info-section {
		padding: 32rpx;

		.info-title {
			font-size: 30rpx;
			font-weight: 600;
			color: var(--color-title);
			margin-bottom: 24rpx;
			padding-bottom: 24rpx;
			border-bottom: 1rpx solid var(--color-line);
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

		.info-item {
			display: flex;
			justify-content: space-between;
			align-items: center;
			padding: 24rpx 0;
			border-bottom: 1rpx solid var(--color-line);

			&:last-child {
				border-bottom: none;
			}

			.info-label {
				font-size: 28rpx;
				color: var(--color-body);
			}

			.info-value {
				font-size: 28rpx;
				color: var(--color-title);
				max-width: 60%;
				text-align: right;

				&.uid {
					font-size: 24rpx;
					color: var(--color-placeholder);
					word-break: break-all;
				}
			}
		}
	}

	/* ============================================================
	   裁剪弹窗
	============================================================ */
	.crop-container {
		width: 100%;
		padding: 32rpx;

		.crop-tips {
			margin-top: 32rpx;
			text-align: center;
			font-size: 24rpx;
			color: var(--color-placeholder);
		}
	}

	/* ============================================================
	   响应式适配
	============================================================ */
	@media (max-width: 768px) {
		.account-management {
			padding: 20rpx;
		}

		.list-section,
		.user-info-section {
			padding: 0 24rpx;
			margin-bottom: 20rpx;
		}

		.avatar-item,
		.list-item {
			height: 100rpx;

			.item-label {
				font-size: 28rpx;
			}
		}
		
		.user-info-section {
			padding: 24rpx;
		}

		.info-item {
			.info-label,
			.info-value {
				font-size: 26rpx;
			}
		}
	}
</style>