<template>
	<view class="app register">
		<!-- 状态栏占位 -->
		<view class="status-placeholder" :style="{ height: statusBarHeight + 'px' }"></view>

		<view class="content">
			<!-- 头部logo区 -->
			<view class="header-box">
				<view class="logo-wrapper">
					<image class="logo" :src="logoImage" mode="aspectFit"></image>
				</view>
				<text class="title">新用户注册</text>
				<text class="tips">欢迎加入，请填写以下信息完成注册</text>
			</view>

			<!-- 主体表单 -->
			<view class="form-box">
				<view class="form-item">
					<text class="form-label">手机号码</text>
					<view class="input-wrapper">
						<u-icon name="phone" size="20" color="#B89D6A" class="input-icon"></u-icon>
						<input class="form-input" v-model="form1.mobile" type="text" :maxlength="11"
							placeholder="请输入手机号" placeholder-style="color:#949494" />
					</view>
				</view>

				<view class="form-item">
					<text class="form-label">设置密码</text>
					<view class="input-wrapper">
						<u-icon name="lock" size="20" color="#B89D6A" class="input-icon"></u-icon>
						<input class="form-input" v-model="form1.password" type="password"
							placeholder="请输入新密码" placeholder-style="color:#949494" />
					</view>
				</view>

				<view class="form-item">
					<text class="form-label">确认密码</text>
					<view class="input-wrapper">
						<u-icon name="lock" size="20" color="#B89D6A" class="input-icon"></u-icon>
						<input class="form-input" v-model="form1.password2" type="password"
							placeholder="请再次输入新密码" placeholder-style="color:#949494" />
					</view>
				</view>

				<view class="form-item">
					<text class="form-label">验证码</text>
					<view class="input-wrapper code-wrapper">
						<u-icon name="coupon" size="20" color="#B89D6A" class="input-icon"></u-icon>
						<input class="form-input" v-model="form1.code" type="number" :maxlength="6"
							placeholder="请输入6位验证码" placeholder-style="color:#949494" />
						<!-- 验证码倒计时组件 -->
						<view class="code-btn-wrapper">
							<vk-data-verification-code seconds="60" :mobile="form1.mobile" type="register"
								custom-style="font-size: 26rpx; color: #2D503E; font-weight: 500;"></vk-data-verification-code>
						</view>
					</view>
				</view>
			</view>

			<!-- 注册按钮 -->
			<view class="login-btn">
				<button class="btn" hover-class="hover" shape="circle" @click="loginBySms" :plain="false"
					:hair-line="false">
					注 册
				</button>
			</view>

			<!-- 底部协议 -->
			<view class="footer">
				<checkbox-group @change="checkboxChange" class="agreement-group">
					<label class="agreement-label">
						<checkbox class="footer-checkbox" :checked="form1.agreement" active-color="#2D503E"
							shape="circle"></checkbox>
						<text class="agreement-text">我已阅读并同意</text>
					</label>
				</checkbox-group>
				<navigator url="" open-type="navigate" class="agreement-link">《用户协议》</navigator>
			</view>
		</view>
	</view>
</template>

<script>
	let vk = uni.vk;
	export default {
		data() {
			return {
				statusBarHeight: 20,
				form1: {
					agreement: false,
					mobile: "",
					password: "",
					password2: "",
					code: "",
					type: "register"
				},
				scrollTop: 0,
				isRotate: false,
				logoImage: "/static/logo.png",
			}
		},
		onPageScroll(e) {
			this.scrollTop = e.scrollTop;
		},
		onLoad(options) {
			vk = uni.vk;
			this.initLayout();
			this.init(options);
		},
		onReady() {},
		onShow() {},
		onHide() {},
		onPullDownRefresh() {
			setTimeout(() => {
				uni.stopPullDownRefresh();
			}, 1000);
		},
		onShareAppMessage(options) {},
		methods: {
			initLayout() {
				try {
					const sysInfo = uni.getSystemInfoSync();
					this.statusBarHeight = sysInfo.statusBarHeight || 20;
				} catch (e) {
					this.statusBarHeight = 20;
				}
			},
			init(options = {}) {
				console.log("init: ", options);
			},
			pageTo(path) {
				vk.navigateTo(path);
			},
			checkboxChange(e) {
				let that = this;
				let value = e.detail.value || [];
				if (value.length > 0 && value[0]) {
					that.form1.agreement = true;
				} else {
					that.form1.agreement = false;
				}
			},
			// 登录(手机号+验证码) 不存在会自动注册
			loginBySms() {
				let that = this;
				if (that.isRotate) return false;
				const { agreement, mobile, code, password, password2 } = that.form1;
				if (!agreement) {
					vk.toast('请阅读并同意用户服务及隐私协议', "none");
					return;
				}
				if (!vk.pubfn.test(mobile, 'mobile')) {
					vk.toast('请输入正确的手机号码', "none");
					return;
				}
				if (!vk.pubfn.test(password, 'pwd')) {
					vk.toast('密码以字母开头，长度在6~18之间，只能包含字母、数字和下划线', "none");
					return;
				}
				if (!vk.pubfn.test(password2, 'pwd')) {
					vk.toast('密码以字母开头，长度在6~18之间，只能包含字母、数字和下划线', "none");
					return;
				}
				if (password != password2) {
					vk.toast('两次密码必须相同!', "none");
					return;
				}
				if (!vk.pubfn.test(code, 'mobileCode')) {
					vk.toast('验证码格式为6位数字', "none");
					return;
				}
				that.isRotate = true;
				vk.userCenter.loginBySms({
					data: that.form1,
					success: (data) => {
						that.isRotate = false;
						if (data.type == "login") {
							vk.toast("登录成功!");
						} else {
							vk.toast("注册成功!");
						}
						setTimeout(() => {
							let pages = getCurrentPages();
							if (pages.length > 1) {
								vk.navigateBack();
							} else {
								vk.navigateToHome();
							}
						}, 1000);
					},
					complete: () => {
						that.isRotate = false;
					}
				});
			}
		},
		computed: {}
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

	.app {
		min-height: 100vh;
		background-color: var(--color-bg);
		background-image:
			radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
			radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
	}

	.status-placeholder {
		width: 100%;
		flex-shrink: 0;
	}

	.content {
		flex: 1;
		padding: var(--gap-lg) 50rpx 60rpx;
		display: flex;
		flex-direction: column;
	}

	/* ============================================================
	   头部 Logo
	============================================================ */
	.header-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin: 20rpx 0 40rpx;

		.logo-wrapper {
			width: 140rpx;
			height: 140rpx;
			border-radius: 28rpx;
			background: #FFFEFB;
			border: 1rpx solid var(--color-gold);
			display: flex;
			align-items: center;
			justify-content: center;
			box-shadow: var(--shadow-card);
			margin-bottom: var(--gap-md);

			.logo {
				width: 100rpx;
				height: 100rpx;
				border-radius: 20rpx;
			}
		}

		.title {
			font-size: 40rpx;
			font-weight: 600;
			color: var(--color-title);
			letter-spacing: 2rpx;
			margin-bottom: var(--gap-xs);
		}

		.tips {
			font-size: 26rpx;
			color: var(--color-placeholder);
		}
	}

	/* ============================================================
	   表单卡片
	============================================================ */
	.form-box {
		background: linear-gradient(160deg, #FFFEFB 0%, #FDFAF4 100%);
		border-radius: var(--radius-lg);
		border: 1rpx solid var(--color-line);
		padding: var(--gap-xl) var(--gap-lg);
		box-shadow: var(--shadow-card);
		margin-bottom: 48rpx;

		.form-item {
			margin-bottom: var(--gap-lg);

			&:last-child {
				margin-bottom: 0;
			}

			.form-label {
				display: block;
				font-size: 28rpx;
				font-weight: 600;
				color: var(--color-title);
				margin-bottom: var(--gap-sm);
				padding-left: 4rpx;
			}

			.input-wrapper {
				display: flex;
				align-items: center;
				height: 88rpx;
				background: rgba(255, 255, 255, 0.88);
				border: 1rpx solid var(--color-line);
				border-radius: var(--radius-md);
				padding: 0 var(--gap-md);
				transition: border-color 0.2s;

				&:focus-within {
					border-color: var(--color-gold);
				}

				.input-icon {
					margin-right: var(--gap-sm);
					flex-shrink: 0;
				}

				.form-input {
					flex: 1;
					font-size: 28rpx;
					color: var(--color-title);
					height: 100%;
					background: transparent;
					border: none;
					outline: none;
				}

				&.code-wrapper {
					padding-right: 6rpx;

					.code-btn-wrapper {
						flex-shrink: 0;
						padding: 0 16rpx;
						border-left: 1rpx solid var(--color-line);
						height: 60rpx;
						display: flex;
						align-items: center;
						justify-content: center;
					}
				}
			}
		}
	}

	/* ============================================================
	   注册按钮
	============================================================ */
	.login-btn {
		display: flex;
		justify-content: center;
		margin-bottom: 40rpx;

		.btn {
			width: 100%;
			max-width: 600rpx;
			height: 90rpx;
			line-height: 90rpx;
			background: var(--color-primary);
			color: #ffffff;
			border-radius: 48rpx;
			font-size: 34rpx;
			font-weight: 500;
			letter-spacing: 4rpx;
			border: none;
			box-shadow: 0 12rpx 32rpx rgba(45, 80, 62, 0.25);
			transition: all 0.25s;

			&:active,
			&.hover {
				transform: scale(0.97);
				background: #203a2d;
				box-shadow: 0 6rpx 16rpx rgba(45, 80, 62, 0.20);
			}

			&::after {
				border: none;
			}
		}
	}

	/* ============================================================
	   底部协议
	============================================================ */
	.footer {
		display: flex;
		justify-content: center;
		align-items: center;
		flex-wrap: wrap;
		gap: 6rpx;
		padding-bottom: 20rpx;

		.agreement-group {
			display: flex;
			align-items: center;
		}

		.agreement-label {
			display: flex;
			align-items: center;
		}

		.footer-checkbox {
			transform: scale(0.75);
			margin-right: 4rpx;
		}

		.agreement-text {
			font-size: 24rpx;
			color: var(--color-body);
		}

		.agreement-link {
			font-size: 24rpx;
			color: var(--color-primary);
			font-weight: 500;
		}
	}

	/* 响应式适配 */
	@media (max-width: 750px) {
		.content {
			padding: 20rpx 36rpx 40rpx;
		}

		.header-box {
			margin: 10rpx 0 30rpx;
			.logo-wrapper {
				width: 120rpx;
				height: 120rpx;
			}
			.title {
				font-size: 36rpx;
			}
		}

		.form-box {
			padding: var(--gap-lg) 32rpx;
			.form-item {
				.form-label {
					font-size: 26rpx;
				}
				.input-wrapper {
					height: 80rpx;
					.form-input {
						font-size: 26rpx;
					}
				}
			}
		}

		.login-btn .btn {
			height: 84rpx;
			line-height: 84rpx;
			font-size: 30rpx;
		}
	}
</style>