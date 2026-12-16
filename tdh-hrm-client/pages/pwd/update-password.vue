<template>
	<view class="page">
		<view class="password-form">
			<!-- 表单卡片 -->
			<view class="form-card">
				<u-form :model="password" :rules="rules" ref="form" label-position="top">
					<!-- 原密码 -->
					<u-form-item label="原密码" prop="oldPassword" border-bottom>
						<u-input v-model="password.oldPassword" :type="showOldPassword ? 'text' : 'password'"
							placeholder="请输入原密码" :clearable="false" :border="false" class="custom-input">
							<template slot="prefix">
								<u-icon name="lock" size="36" color="#B89D6A"></u-icon>
							</template>
							<template slot="suffix">
								<u-icon :name="showOldPassword ? 'eye-fill' : 'eye'" size="36" color="#949494"
									@click="showOldPassword = !showOldPassword"></u-icon>
							</template>
						</u-input>
					</u-form-item>

					<!-- 新密码 -->
					<u-form-item label="新密码" prop="newPassword" border-bottom>
						<u-input v-model="password.newPassword" :type="showNewPassword ? 'text' : 'password'"
							placeholder="请输入新密码" :clearable="false" :border="false" class="custom-input">
							<template slot="prefix">
								<u-icon name="lock-open" size="36" color="#B89D6A"></u-icon>
							</template>
							<template slot="suffix">
								<u-icon :name="showNewPassword ? 'eye-fill' : 'eye'" size="36" color="#949494"
									@click="showNewPassword = !showNewPassword"></u-icon>
							</template>
						</u-input>
					</u-form-item>

					<!-- 确认新密码 -->
					<u-form-item label="确认新密码" prop="passwordConfirmation" border-bottom>
						<u-input v-model="password.passwordConfirmation"
							:type="showConfirmPassword ? 'text' : 'password'" placeholder="请再次输入新密码" :clearable="false"
							:border="false" class="custom-input" @confirm="submitForm">
							<template slot="prefix">
								<u-icon name="checkmark-circle" size="36" color="#B89D6A"></u-icon>
							</template>
							<template slot="suffix">
								<u-icon :name="showConfirmPassword ? 'eye-fill' : 'eye'" size="36" color="#949494"
									@click="showConfirmPassword = !showConfirmPassword"></u-icon>
							</template>
						</u-input>
					</u-form-item>
				</u-form>

				<!-- 密码规则提示 -->
				<view class="password-rules">
					<view class="rule-title">密码规则：</view>
					<view class="rule-item">
						<u-icon name="checkmark" size="24" color="#2D503E"
							v-if="password.newPassword.length >= 6"></u-icon>
						<u-icon name="close" size="24" color="#E74C3C" v-else></u-icon>
						<text class="rule-text">长度6-20位</text>
					</view>
					<view class="rule-item">
						<u-icon name="checkmark" size="24" color="#2D503E"
							v-if="/[a-zA-Z]/.test(password.newPassword)"></u-icon>
						<u-icon name="close" size="24" color="#E74C3C" v-else></u-icon>
						<text class="rule-text">包含字母</text>
					</view>
					<view class="rule-item">
						<u-icon name="checkmark" size="24" color="#2D503E"
							v-if="/\d/.test(password.newPassword)"></u-icon>
						<u-icon name="close" size="24" color="#E74C3C" v-else></u-icon>
						<text class="rule-text">包含数字</text>
					</view>
					<view class="rule-item">
						<u-icon name="checkmark" size="24" color="#2D503E"
							v-if="password.newPassword && password.passwordConfirmation && password.newPassword === password.passwordConfirmation"></u-icon>
						<u-icon name="close" size="24" color="#E74C3C" v-else></u-icon>
						<text class="rule-text">两次输入一致</text>
					</view>
				</view>

				<!-- 提交按钮 -->
				<view class="submit-section">
					<u-button shape="circle" :disabled="!canSubmit" @click="submitForm" :customStyle="{
					  height: '60rpx',
					  fontSize: '30rpx',
					  marginTop: '70rpx',
					  background: '#E8F0EC',
					  color: '#B89D6A',
					  border: 'none'
					}">
						确认修改
					</u-button>
					<view class="reset-section" @click="resetForm">
						<text class="reset-text">重置表单</text>
					</view>
				</view>
			</view>

			<!-- 安全提示 -->
			<view class="security-tips">
				<view class="tips-title">
					<view class="tips-icon">
						<u-icon name="info-circle" size="32" color="#2D503E"></u-icon>
					</view>
					<text class="tips-title-text">安全提示</text>
				</view>
				<view class="tips-content">
					<text class="tip-item">1. 请不要使用过于简单的密码，如123456、password等</text>
					<text class="tip-item">2. 建议使用字母、数字和特殊字符的组合</text>
					<text class="tip-item">3. 定期更换密码可提高账户安全性</text>
					<text class="tip-item">4. 修改密码后需要重新登录</text>
				</view>
			</view>
		</view>

		<!-- 加载状态 -->
		<u-loading-page :loading="isLoading" loading-text="修改中..." color="#B89D6A" bgColor="#F8F6F1"></u-loading-page>
	</view>
</template>

<script>
	import {
		mapMutations
	} from 'vuex'
	export default {
		data() {
			return {
				showOldPassword: false,
				showNewPassword: false,
				showConfirmPassword: false,
				isLoading: false,
				password: {
					oldPassword: '',
					newPassword: '',
					passwordConfirmation: ''
				},
				rules: {
					oldPassword: [{
						required: true,
						message: '请输入原密码',
						trigger: ['blur', 'change']
					}],
					newPassword: [{
							required: true,
							message: '请输入新密码',
							trigger: ['blur', 'change']
						},
						{
							min: 6,
							max: 20,
							message: '密码长度需在6-20位之间',
							trigger: ['blur', 'change']
						},
						{
							pattern: /^(?=.*[a-zA-Z])(?=.*\d)/,
							message: '密码需包含字母和数字',
							trigger: ['blur', 'change']
						}
					],
					passwordConfirmation: [{
							required: true,
							message: '请确认新密码',
							trigger: ['blur', 'change']
						},
						{
							validator: (rule, value, callback) => {
								if (value !== this.password.newPassword) {
									callback(new Error('两次输入的密码不一致'))
								} else {
									callback()
								}
							},
							trigger: ['blur', 'change']
						}
					]
				}
			}
		},
		computed: {
			canSubmit() {
				return this.password.oldPassword &&
					this.password.newPassword &&
					this.password.passwordConfirmation &&
					this.password.newPassword.length >= 6 &&
					this.password.newPassword.length <= 20 &&
					/[a-zA-Z]/.test(this.password.newPassword) &&
					/\d/.test(this.password.newPassword) &&
					this.password.newPassword === this.password.passwordConfirmation;
			}
		},
		onLoad() {
			uni.setNavigationBarTitle({
				title: '修改密码'
			});
		},
		methods: {
			...mapMutations(['logout']),

			navBack() {
				uni.navigateBack();
			},

			submitForm() {
				this.$refs.form.validate(valid => {
					if (valid) {
						this.save(this.password)
					}
				})
			},

			resetForm() {
				this.password = {
					oldPassword: '',
					newPassword: '',
					passwordConfirmation: ''
				};
				this.showOldPassword = false;
				this.showNewPassword = false;
				this.showConfirmPassword = false;
				this.$refs.form.resetFields();
			},

			async save(formData) {
				let that = this;
				this.isLoading = true;

				try {
					vk.userCenter.updatePwd({
						data: {
							...formData
						},
						success: (data) => {
							uni.showModal({
								title: '修改成功',
								content: '密码修改成功，请重新登录',
								showCancel: false,
								confirmText: '重新登录',
								confirmColor: '#2D503E',
								success: (modalRes) => {
									if (modalRes.confirm) {
										vk.userCenter.logout({
											success: (data) => {
												vk.navigateToLogin();
											},
											fail: (err) => {
												console.error('退出登录失败:', err);
												uni.showToast({
													title: '切换失败，请重试',
													icon: 'none'
												})
											}
										})
									}
								}
							});
						},
						fail: () => {
							uni.showToast({
								title: '修改失败',
								icon: 'none',
								duration: 2000
							});
						}
					});

				} catch (e) {
					console.error('修改密码失败:', e);
					uni.showToast({
						title: '网络错误，请稍后重试',
						icon: 'none',
						duration: 2000
					});
				} finally {
					this.isLoading = false;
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
		padding-bottom: 40rpx;
		box-sizing: border-box;
	}

	.password-form {
		padding: var(--gap-lg);
	}

	/* ============================================================
	   表单卡片
	============================================================ */
	.form-card {
		background: linear-gradient(160deg, #FFFEFB 0%, #FDFAF4 100%);
		border-radius: var(--radius-lg);
		padding: var(--gap-xl) var(--gap-lg);
		box-shadow: var(--shadow-card);
		border: 1rpx solid var(--color-line);

		.form-title {
			font-size: 36rpx;
			font-weight: 600;
			color: var(--color-title);
			margin-bottom: 40rpx;
			text-align: center;
		}

		::v-deep .u-form-item {
			padding: 30rpx 0;
			margin: 0;

			&::after {
				border-color: var(--color-line) !important;
			}

			.u-form-item__body {
				align-items: center;
			}

			.u-form-item__body__label {
				font-size: 28rpx;
				color: var(--color-title);
				font-weight: 600;
				margin-bottom: 20rpx;
				display: block;
			}
		}

		.custom-input {
			font-size: 32rpx;
			height: 80rpx;
			line-height: 80rpx;

			::v-deep .u-input__content {
				padding-left: 0;
			}

			::v-deep .u-input__content__prefix-icon {
				margin-right: 20rpx;
			}

			::v-deep .u-input__content__field-wrapper__field {
				padding: 0;
				color: var(--color-title);
			}

			::v-deep .u-input__content__field-wrapper__placeholder {
				color: var(--color-placeholder);
				font-size: 32rpx;
			}
		}
	}

	/* ============================================================
	   密码规则提示
	============================================================ */
	.password-rules {
		margin: var(--gap-xl) 0;
		padding: var(--gap-lg);
		background: #FFFEFB;
		border-radius: var(--radius-md);
		border: 1rpx solid var(--color-gold);

		.rule-title {
			font-size: 28rpx;
			font-weight: 600;
			color: var(--color-primary);
			margin-bottom: var(--gap-md);
		}

		.rule-item {
			display: flex;
			align-items: center;
			margin-bottom: var(--gap-sm);

			&:last-child {
				margin-bottom: 0;
			}

			.rule-text {
				font-size: 24rpx;
				color: var(--color-body);
				margin-left: 12rpx;
			}
		}
	}

	/* ============================================================
	   提交按钮区域
	============================================================ */
	.submit-section {
		::v-deep .u-button {
			border: none !important;
			box-shadow: 0 8rpx 16rpx rgba(45, 80, 62, 0.20);
			transition: all 0.2s;

			&:active {
				transform: translateY(2rpx);
			}
		}

		::v-deep .u-button--disabled {
			background: #C8D0CB !important;
			opacity: 0.7;
			box-shadow: none;
		}

		.reset-section {
			display: flex;
			justify-content: center;
			margin-top: var(--gap-lg);

			.reset-text {
				font-size: 28rpx;
				color: var(--color-primary);
				font-weight: 500;
				padding: 8rpx 24rpx;
				border-radius: 30rpx;
				background: var(--color-primary-light);
				border: 1rpx solid var(--color-gold);
				transition: background 0.2s;

				&:active {
					background: #dce8e1;
				}
			}
		}
	}

	/* ============================================================
	   安全提示
	============================================================ */
	.security-tips {
		background: var(--color-card);
		border-radius: var(--radius-lg);
		padding: var(--gap-lg);
		margin-top: var(--gap-lg);
		box-shadow: var(--shadow-card);
		border: 1rpx solid var(--color-line);

		.tips-title {
			display: flex;
			align-items: center;
			margin-bottom: var(--gap-md);

			.tips-icon {
				width: 56rpx;
				height: 56rpx;
				border-radius: 50%;
				background: var(--color-primary-light);
				border: 1rpx solid var(--color-gold);
				display: flex;
				align-items: center;
				justify-content: center;
				margin-right: 16rpx;
			}

			.tips-title-text {
				font-size: 28rpx;
				font-weight: 600;
				color: var(--color-title);
			}
		}

		.tips-content {
			.tip-item {
				display: block;
				font-size: 24rpx;
				color: var(--color-body);
				line-height: 1.6;
				margin-bottom: var(--gap-md);

				&:last-child {
					margin-bottom: 0;
				}

				&::before {
					content: "• ";
					color: var(--color-gold);
					font-weight: bold;
				}
			}
		}
	}

	/* ============================================================
	   响应式适配
	============================================================ */
	@media (max-width: 768px) {
		.password-form {
			padding: 20rpx;
		}

		.form-card {
			padding: 32rpx 24rpx;

			.form-title {
				font-size: 32rpx;
				margin-bottom: 32rpx;
			}

			::v-deep .u-form-item {
				padding: 24rpx 0;

				.u-form-item__body__label {
					font-size: 26rpx;
				}
			}

			.custom-input {
				font-size: 28rpx;
			}
		}

		.password-rules {
			padding: 24rpx;
			margin: 32rpx 0;

			.rule-title {
				font-size: 26rpx;
			}

			.rule-item {
				.rule-text {
					font-size: 22rpx;
				}
			}
		}

		.security-tips {
			padding: 24rpx;

			.tips-title {
				.tips-title-text {
					font-size: 26rpx;
				}
			}

			.tips-content {
				.tip-item {
					font-size: 22rpx;
				}
			}
		}
	}
</style>