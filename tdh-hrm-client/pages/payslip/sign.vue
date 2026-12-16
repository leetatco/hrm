<template>
	<view class="sign-page">
		<!-- ================= 工资明细区域 ================= -->
		<view class="detail-container" v-if="!showSignBoard">
			<!-- 可滚动区域 -->
			<scroll-view class="detail-scroll" scroll-y :refresher-enabled="true" :refresher-triggered="refreshing"
				@refresherrefresh="onRefresh">
				<u-refresh slot="refresher" :refresher-triggered="refreshing" @refresh="onRefresh" color="#B89D6A"></u-refresh>

				<!-- 薪资卡片 -->
				<view class="detail-card" v-if="salaryData">
					<view class="detail-header">
						<text class="name">月份</text>
						<text class="ym">{{ formatDate(salaryData.attendance_ym) }}</text>
					</view>

					<!-- 第一块：应发工资 -->
					<view class="group">
						<view class="detail-body" v-for="key in group1" :key="key">
							<!-- 加粗应发工资行 -->
							<view class="row" v-if="salaryData[key]" :class="{ 'gross-row': key === 'gross_salary' }">
								<text class="label">{{ fieldLabels[key] }}</text>
								<text class="value">{{ salaryData[key] }}</text>
							</view>
						</view>
					</view>

					<!-- 第二块：应扣项 -->
					<view class="group">
						<view class="group-title">应扣项</view>
						<view class="detail-body" v-for="key in group2" :key="key">
							<view class="row" v-if="salaryData[key]">
								<text class="label">{{ fieldLabels[key] }}</text>
								<text class="value">{{ salaryData[key] }}</text>
							</view>
						</view>
					</view>

					<!-- 第三块：实发工资 -->
					<view class="row real-salary-row" v-if="salaryData.real_salary">
						<text class="real-salary-label">实发工资</text>
						<text class="real-salary-value">{{ salaryData.real_salary }}</text>
					</view>
				</view>
				
				<view v-else class="loading-detail">
					<u-loading-icon mode="circle" text="加载明细中..." color="#B89D6A"></u-loading-icon>
				</view>
				
				<!-- 温馨提醒 -->
				<view class="reminder" v-if="salaryData">
					<text class="reminder-icon">💡</text>
					<text>温馨提醒：请尊重薪酬隐私，不打听不泄露；核对工资后签名，有疑问请当日内联系人事部，逾期未签名将视同无异议。</text>
				</view>
			</scroll-view>

			<!-- ====== 签名按钮（固定在底部） ====== -->
			<view class="btn-sign-wrapper">
				<u-button shape="circle" @click="openSignBoard" :customStyle="{
				              height: '90rpx',
				              fontSize: '32rpx',
				              marginTop: '70rpx',
				              background: '#E8F0EC',
				              color: '#2D503E',
				              border: 'none'
				            }">
					签 名
				</u-button>				
			</view>
		</view>

		<!-- ================= 原始签名板区域（支持横屏） ================= -->
		<view class="sign-board-full" v-else>
			<view class="wrapper">
				<view class="handBtn">
					<!-- #ifdef MP-WEIXIN -->
					<image @click="selectColorEvent('black','#1A1A1A')"
						:src="selectColor === 'black' ? '/static/other/color_black_selected.png' : '/static/other/color_black.png'"
						class="black-select"></image>
					<image
						:src="selectColor === 'red' ? '/static/other/color_red_selected.png' : '/static/other/color_red.png'"
						class="red-select"></image>
					<!-- #endif -->
					<!-- #ifndef MP-WEIXIN -->
					<div class="color_pic" :style="{background:lineColor}" @click="showPickerColor=true"></div>
					<!-- #endif -->
					<button @click="clear" :disabled="lastSignatureUrl" class="delBtn">清空</button>
					<button @click="previewCanvasImg" :disabled="lastSignatureUrl" class="previewBtn">预览</button>
					<button @click="undo" :disabled="lastSignatureUrl" class="undoBtn">撤销</button>
					<button @click="closeSignBoard" class="closeBtn">关闭</button>
					<button @click="submitSign" class="subBtn">确认</button>
				</view>
				<view class="handCenter">
					<canvas class="handWriting" :disable-scroll="true" @touchstart="uploadScaleStart"
						@touchmove="uploadScaleMove" @touchend="uploadScaleEnd" canvas-id="handWriting"></canvas>
				</view>
				<view class="handRight">
					<view class="handTitle">请签名</view>
				</view>
			</view>
			<!-- 隐藏的用于旋转导出的 Canvas -->
			<canvas type="2d" id="rotateCanvas" style="position: absolute; left: -9999px; top: -9999px;"></canvas>
			<pickerColor :isShow="showPickerColor" :bottom="0" @callback='getPickerColor' />
		</view>
		<!-- 自定义 Toast -->
		<custom-toast ref="toast" />
	</view>
</template>

<script>
	import pickerColor from "@/components/picker-color/picker-color.vue";
	import customToast from "@/components/custom-toast/custom-toast.vue";

	export default {
		components: {
			pickerColor,
			customToast
		},
		data() {
			return {
				_id: '',
				attendance_ym: '',
				salaryData: null,
				showSignBoard: false,
				refreshing: false,
				loading: false,
				lastSignatureUrl: '', // 历史签名图片URL
				fieldLabels: {
					base_salary: '基本工资',
					performance_salary: '绩效工资',
					overtime_fee: '固定加班',
					penalty_fund: "社保补偿金",
					housing_fund: "公积补偿金",
					annual_allowance: "年度补偿金",
					floating_bonus: "浮动奖励",
					confidentiality_fee: "保密费",
					work_days: "应勤天数",
					real_days: "实际出勤",
					gross_salary: '应发工资',
					overtime_cost: "加班费",
					free_cost: "放假补助",
					grant: "补助",
					agency_fee: "介绍费",
					other_cost: "其它",
					we_cost: '水电',
					clothes_cost: "工衣",
					earlytime_cost: "迟到早退",
					missed_cost: "未打卡",
					loan_cost: '借款',
					this_month_sb: "本月社保",
					this_month_dk: "本月代扣部份",
					dkgs: "代扣个税",
					real_salary: '实发工资',
					company_sb: "公司部份社保",
					company_gjj: "公司部份公积金",
					last_month_sb: "下月社保",
					last_month_gjj: "下月公积金"
				},
				group1: [
					'base_salary', 'performance_salary', 'overtime_fee',
					'penalty_fund', 'housing_fund', 'annual_allowance',
					'floating_bonus', 'confidentiality_fee', 'work_days',
					'real_days', 'gross_salary', 'overtime_cost',
					'free_cost', 'grant', 'agency_fee', 'other_cost'
				],
				group2: [
					'we_cost', 'clothes_cost', 'earlytime_cost',
					'missed_cost', 'loan_cost', 'this_month_sb',
					'this_month_dk', 'dkgs'
				],
				group3: ['real_salary'],
				group4: [
					'company_sb', 'company_gjj',
					'last_month_sb', 'last_month_gjj'
				],
				showPickerColor: false,
				ctx: '',
				canvasWidth: 0,
				canvasHeight: 0,
				selectColor: 'black',
				lineColor: '#1A1A1A',
				points: [],
				historyList: [],
				currentStrokePoints: [],
				pointQueue: [],
				rafId: null,
				isDrawing: false,
				isReplaying: false,
				canAddHistory: true,
				requestAnimationFrame: null, // 兼容函数
				cancelAnimationFrame: null, // 兼容函数
				getImagePath: () => {
					return new Promise((resolve) => {
						uni.canvasToTempFilePath({
							canvasId: 'handWriting',
							fileType: 'png',
							quality: 1,
							success: res => resolve(res.tempFilePath),
						})
					})
				},
				toDataURL: void 0,
			};
		},
		props: {
			minSpeed: {
				type: Number,
				default: 1.5
			},
			minWidth: {
				type: Number,
				default: 3
			},
			maxWidth: {
				type: Number,
				default: 10
			},
			openSmooth: {
				type: Boolean,
				default: true
			},
			maxHistoryLength: {
				type: Number,
				default: 20
			},
			maxWidthDiffRate: {
				type: Number,
				default: 20
			},
			bgColor: {
				type: String,
				default: ''
			},
		},
		onLoad(options) {
			this._id = options._id || '';
			this.attendance_ym = options.attendance_ym || '';
			this.loadDetail();
			this.ctx = uni.createCanvasContext("handWriting");

			// ======== 兼容 requestAnimationFrame / cancelAnimationFrame ========
			this.requestAnimationFrame = (fn) => {
				if (typeof requestAnimationFrame === 'function') {
					return requestAnimationFrame(fn);
				} else if (typeof uni.requestAnimationFrame === 'function') {
					return uni.requestAnimationFrame(fn);
				} else {
					return setTimeout(fn, 16); // 约 60fps
				}
			};
			this.cancelAnimationFrame = (id) => {
				if (typeof cancelAnimationFrame === 'function') {
					cancelAnimationFrame(id);
				} else if (typeof uni.cancelAnimationFrame === 'function') {
					uni.cancelAnimationFrame(id);
				} else {
					clearTimeout(id);
				}
			};
		},
		methods: {
			closeSignBoard() {
				this.showSignBoard = false;
			},

			// ================= 加载明细（支持下拉刷新） =================
			async loadDetail(fromRefresh = false) {
				if (this.loading) return;
				this.loading = true;
				if (fromRefresh) {
					this.refreshing = true;
				}
				const card = vk.getVuex('$user.employeeInfo.card') || '';
				try {
					if (!this._id && !this.attendance_ym) {
						this.$refs.toast.showToast('参数错误');
						return;
					}
					const res = await vk.callFunction({
						url: 'admin/hrm/salary/sys/payslip/getDetail',
						data: {
							_id: this._id,
							card
						}
					});
					if (res.code === 0) {
						this.salaryData = res.rows[0] || {};
						const extra = res.extra;
						if (extra.lastSignatureUrl) {
							this.lastSignatureUrl = extra.lastSignatureUrl;
						} else {
							this.lastSignatureUrl = '';
						}
					} else {
						this.$refs.toast.showToast(res.msg || '获取薪资失败');
					}
				} catch (e) {
					this.$refs.toast.showToast('网络异常');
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
				this.loadDetail(true);
			},

			formatDate(val) {
				if (!val) return '';
				const d = new Date(val);
				return `${d.getFullYear()}年${String(d.getMonth() + 1).padStart(2, '0')}月`;
			},

			openSignBoard() {
				this.showSignBoard = true;
				this.$nextTick(() => {
					this.getCanvasSize();
				});
			},

			// 获取画布尺寸并初始化
			getCanvasSize() {
				uni.createSelectorQuery().select('.handCenter').boundingClientRect(rect => {
					if (rect && rect.width) {
						this.canvasWidth = rect.width;
						this.canvasHeight = rect.height;
						this.clear(); // 清空画布，重置历史
						if (this.lastSignatureUrl) {
							this.drawByImage(this.lastSignatureUrl);
						}
					} else {
						setTimeout(this.getCanvasSize, 100);
					}
				}).exec();
			},

			getTempFilePath() {
				return new Promise((resolve, reject) => {
					uni.canvasToTempFilePath({
						canvasId: 'handWriting',
						fileType: 'png',
						quality: 1,
						success: res => resolve(res.tempFilePath),
						fail: reject
					});
				});
			},

			// ================= 提交签名（横屏导出） =================						
			async submitSign() {
				if (this.isEmpty()) {
					this.$refs.toast.showToast('请先签名');
					return;
				}
			
				try {
					// ================= 如果已有签名，直接使用已有签名地址，不再重新上传 =================
					if (this.lastSignatureUrl) {
						this.$refs.toast.showLoading('正在提交...');
						const saveRes = await vk.callFunction({
							url: 'admin/hrm/salary/sys/payslip/update',
							data: {
								_id: this._id,
								signature_url: this.lastSignatureUrl, // 直接使用已有签名地址
								status: 1
							},
						});
						this.$refs.toast.hide();
						if (saveRes.code === 0) {
							this.$refs.toast.showToast('提交成功');
							setTimeout(() => {
								uni.navigateBack();
							}, 1500);
						} else {
							this.$refs.toast.showToast(saveRes.msg || '提交失败');
						}
						return;
					}
			
					this.$refs.toast.showLoading('正在生成并提交...');
					const tempPath = await this.getTempFilePath();
					const imgInfo = await new Promise((resolve, reject) => {
						uni.getImageInfo({
							src: tempPath,
							success: resolve,
							fail: reject
						});
					});
					const {
						width,
						height
					} = imgInfo;
			
					const nodeInfo = await new Promise((resolve, reject) => {
						const query = uni.createSelectorQuery().in(this);
						query.select('#rotateCanvas').node().exec((res) => {
							if (res && res[0]) {
								resolve(res[0]);
							} else {
								reject(new Error('获取 Canvas 节点失败'));
							}
						});
					});
			
					const canvas = nodeInfo.node;
					const ctx = canvas.getContext('2d');
					canvas.width = height;
					canvas.height = width;
			
					const img = canvas.createImage();
					img.src = tempPath;
					await new Promise((resolve, reject) => {
						img.onload = resolve;
						img.onerror = reject;
					});
			
					ctx.translate(height / 2, width / 2);
					ctx.rotate(-90 * Math.PI / 180);
					ctx.drawImage(img, -width / 2, -height / 2);
			
					const rotatedFilePath = await new Promise((resolve, reject) => {
						uni.canvasToTempFilePath({
							canvas: canvas,
							fileType: 'png',
							quality: 1,
							success: (res) => resolve(res.tempFilePath),
							fail: reject
						});
					});
			
					// ================= 使用 uni-cloud-ext-storage 上传到七牛云 =================
					const cloudPath = `public/signature/${this.attendance_ym}_${Date.now()}.png`;
			
					// 1. 获取上传参数
					const uploadOptionsRes = await vk.callFunction({
						url: 'common/pub/getUploadFileOptions/index', // 根据你的云函数路径调整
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
						uni.uploadFile({
							...uploadOptions.uploadFileOptions,
							filePath: rotatedFilePath,
							success: (res) => {
								if (res.statusCode === 200) {
									resolve(res);
								} else {
									reject(new Error(`上传失败: ${res.statusCode}`));
								}
							},
							fail: reject
						});
					});
			
					// 3. 构建文件访问URL
					const fileUrl = `https://tdhstorage.cntdh.net/${cloudPath}`;
					const fileID = cloudPath;
			
					// 4. 保存签名信息到数据库
					const saveRes = await vk.callFunction({
						url: 'admin/hrm/salary/sys/payslip/update',
						data: {
							_id: this._id,
							signature_url: fileUrl, // 存储完整的访问URL
							file_id: fileID, // 存储文件路径标识
							status: 1
						},
					});
			
					this.$refs.toast.hide();
					if (saveRes.code === 0) {
						this.$refs.toast.showToast('签名成功');
						setTimeout(() => {
							uni.navigateBack();
						}, 1500);
					} else {
						this.$refs.toast.showToast(saveRes.msg || '提交失败');
					}
				} catch (e) {
					this.$refs.toast.hide();
					this.$refs.toast.showToast('操作失败');
					console.error(e);
				}
			},

			getPickerColor(color) {
				this.showPickerColor = false;
				if (color) {
					this.lineColor = color;
				}
			},

			// ================= 触摸事件 =================
			uploadScaleStart(e) {
				this.isDrawing = true;
				this.currentStrokePoints = [];
				this.points = [];
				this.pointQueue = [];

				this.ctx.setStrokeStyle(this.lineColor);
				this.ctx.setLineCap("round");

				const touch = e.touches[0];
				this.pointQueue.push({
					x: touch.x,
					y: touch.y,
					t: Date.now()
				});

				this.startRenderLoop();
			},

			startRenderLoop() {
				const render = () => {
					if (!this.isDrawing) return;
					this.processQueue();
					this.rafId = this.requestAnimationFrame(render);
				};
				this.rafId = this.requestAnimationFrame(render);
			},

			uploadScaleMove(e) {
				if (!this.isDrawing) return;
				const touch = e.changedTouches[0];
				this.pointQueue.push({
					x: touch.x,
					y: touch.y,
					t: Date.now()
				});
			},

			uploadScaleEnd() {
				this.isDrawing = false;
				if (this.rafId) {
					this.cancelAnimationFrame(this.rafId);
					this.rafId = null;
				}
				// 处理剩余队列
				this.processQueue();

				if (this.currentStrokePoints.length > 0) {
					this.historyList.push(this.currentStrokePoints.slice());
					this.historyList = this.historyList.slice(-this.maxHistoryLength);
				}
				this.currentStrokePoints = [];
				this.points = [];
			},

			// 处理队列中的点，执行绘制
			processQueue() {
				if (!this.pointQueue.length) return;
				const queue = this.pointQueue;
				this.pointQueue = [];

				this.canAddHistory = false;

				queue.forEach(pointData => {
					this.initPoint(pointData.x, pointData.y);
					const point = this.points[this.points.length - 1];
					if (point && !this.currentStrokePoints.includes(point)) {
						this.currentStrokePoints.push(point);
					}
					if (this.points.length >= 2) {
						const prePoint = this.points[this.points.length - 2];
						const curPoint = this.points[this.points.length - 1];
						if (this.openSmooth) {
							this.drawSmoothLine(prePoint, curPoint);
						} else {
							this.drawNoSmoothLine(prePoint, curPoint);
						}
					}
				});

				this.ctx.draw && this.ctx.draw(true);
				this.canAddHistory = true;
			},

			initPoint(x, y) {
				var point = {
					x: x,
					y: y,
					t: Date.now()
				};
				var prePoint = this.points.slice(-1)[0];
				if (prePoint && (prePoint.t === point.t || prePoint.x === x && prePoint.y === y)) {
					return;
				}
				if (prePoint && this.openSmooth) {
					var prePoint2 = this.points.slice(-2, -1)[0];
					point.distance = Math.sqrt(Math.pow(point.x - prePoint.x, 2) + Math.pow(point.y - prePoint.y, 2));
					point.speed = point.distance / (point.t - prePoint.t || 0.1);
					point.lineWidth = this.getLineWidth(point.speed);
					if (prePoint2 && prePoint2.lineWidth && point.lineWidth) {
						var rate = (point.lineWidth - prePoint.lineWidth) / prePoint.lineWidth;
						var maxRate = this.maxWidthDiffRate / 100;
						maxRate = maxRate > 1 ? 1 : maxRate < 0.01 ? 0.01 : maxRate;
						if (Math.abs(rate) > maxRate) {
							var per = rate > 0 ? maxRate : -maxRate;
							point.lineWidth = prePoint.lineWidth * (1 + per);
						}
					}
				}
				this.points.push(point);
				this.points = this.points.slice(-3);
			},

			getLineWidth(speed) {
				var minSpeed = this.minSpeed > 10 ? 10 : this.minSpeed < 1 ? 1 : this.minSpeed;
				var addWidth = (this.maxWidth - this.minWidth) * speed / minSpeed;
				var lineWidth = Math.max(this.maxWidth - addWidth, this.minWidth);
				return Math.min(lineWidth, this.maxWidth);
			},

			drawSmoothLine(prePoint, point) {
				var dis_x = point.x - prePoint.x;
				var dis_y = point.y - prePoint.y;
				if (Math.abs(dis_x) + Math.abs(dis_y) <= 2) {
					point.lastX1 = point.lastX2 = prePoint.x + dis_x * 0.5;
					point.lastY1 = point.lastY2 = prePoint.y + dis_y * 0.5;
				} else {
					point.lastX1 = prePoint.x + dis_x * 0.3;
					point.lastY1 = prePoint.y + dis_y * 0.3;
					point.lastX2 = prePoint.x + dis_x * 0.7;
					point.lastY2 = prePoint.y + dis_y * 0.7;
				}
				point.perLineWidth = (prePoint.lineWidth + point.lineWidth) / 2;
				if (typeof prePoint.lastX1 === 'number') {
					this.drawCurveLine(prePoint.lastX2, prePoint.lastY2, prePoint.x, prePoint.y, point.lastX1, point
						.lastY1, point.perLineWidth);
					if (prePoint.isFirstPoint) return;
					if (prePoint.lastX1 === prePoint.lastX2 && prePoint.lastY1 === prePoint.lastY2) return;
					var data = this.getRadianData(prePoint.lastX1, prePoint.lastY1, prePoint.lastX2, prePoint.lastY2);
					var points1 = this.getRadianPoints(data, prePoint.lastX1, prePoint.lastY1, prePoint.perLineWidth / 2);
					var points2 = this.getRadianPoints(data, prePoint.lastX2, prePoint.lastY2, point.perLineWidth / 2);
					this.drawTrapezoid(points1[0], points2[0], points2[1], points1[1]);
				} else {
					point.isFirstPoint = true;
				}
			},

			drawNoSmoothLine(prePoint, point) {
				point.lastX = prePoint.x + (point.x - prePoint.x) * 0.5;
				point.lastY = prePoint.y + (point.y - prePoint.y) * 0.5;
				if (typeof prePoint.lastX === 'number') {
					this.drawCurveLine(prePoint.lastX, prePoint.lastY, prePoint.x, prePoint.y, point.lastX, point.lastY,
						this.maxWidth);
				}
			},

			drawCurveLine(x1, y1, x2, y2, x3, y3, lineWidth) {
				lineWidth = Number(lineWidth.toFixed(1));
				this.ctx.setLineWidth && this.ctx.setLineWidth(lineWidth);
				this.ctx.lineWidth = lineWidth;
				this.ctx.beginPath();
				this.ctx.moveTo(Number(x1.toFixed(1)), Number(y1.toFixed(1)));
				this.ctx.quadraticCurveTo(Number(x2.toFixed(1)), Number(y2.toFixed(1)), Number(x3.toFixed(1)), Number(y3
					.toFixed(1)));
				this.ctx.stroke();
			},

			drawTrapezoid(point1, point2, point3, point4) {
				this.ctx.beginPath();
				this.ctx.moveTo(Number(point1.x.toFixed(1)), Number(point1.y.toFixed(1)));
				this.ctx.lineTo(Number(point2.x.toFixed(1)), Number(point2.y.toFixed(1)));
				this.ctx.lineTo(Number(point3.x.toFixed(1)), Number(point3.y.toFixed(1)));
				this.ctx.lineTo(Number(point4.x.toFixed(1)), Number(point4.y.toFixed(1)));
				this.ctx.setFillStyle && this.ctx.setFillStyle(this.lineColor);
				this.ctx.fillStyle = this.lineColor;
				this.ctx.fill();
			},

			getRadianData(x1, y1, x2, y2) {
				var dis_x = x2 - x1;
				var dis_y = y2 - y1;
				if (dis_x === 0) {
					return {
						val: 0,
						pos: -1
					};
				}
				if (dis_y === 0) {
					return {
						val: 0,
						pos: 1
					};
				}
				var val = Math.abs(Math.atan(dis_y / dis_x));
				if (x2 > x1 && y2 < y1 || x2 < x1 && y2 > y1) {
					return {
						val: val,
						pos: 1
					};
				}
				return {
					val: val,
					pos: -1
				};
			},

			getRadianPoints(radianData, x, y, halfLineWidth) {
				if (radianData.val === 0) {
					if (radianData.pos === 1) {
						return [{
							x: x,
							y: y + halfLineWidth
						}, {
							x: x,
							y: y - halfLineWidth
						}];
					}
					return [{
						y: y,
						x: x + halfLineWidth
					}, {
						y: y,
						x: x - halfLineWidth
					}];
				}
				var dis_x = Math.sin(radianData.val) * halfLineWidth;
				var dis_y = Math.cos(radianData.val) * halfLineWidth;
				if (radianData.pos === 1) {
					return [{
						x: x + dis_x,
						y: y + dis_y
					}, {
						x: x - dis_x,
						y: y - dis_y
					}];
				}
				return [{
					x: x + dis_x,
					y: y - dis_y
				}, {
					x: x - dis_x,
					y: y + dis_y
				}];
			},

			drawBgColor() {
				if (!this.bgColor || !this.canvasWidth || !this.canvasHeight) return;
				this.ctx.setFillStyle && this.ctx.setFillStyle(this.bgColor);
				this.ctx.fillStyle = this.bgColor;
				this.ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);
				this.ctx.draw && this.ctx.draw(true);
			},

			drawByImage(url) {
				if (!this.canvasWidth || !this.canvasHeight) return;
				this.ctx.clearRect(0, 0, this.canvasWidth, this.canvasHeight);
				uni.getImageInfo({
					src: url,
					success: (res) => {
						const {
							width,
							height,
							path
						} = res;
						const isLandscape = width > height;
						if (isLandscape) {
							this.ctx.save();
							this.ctx.translate(this.canvasWidth / 2, this.canvasHeight / 2);
							this.ctx.rotate(90 * Math.PI / 180);
							const scaleX = this.canvasHeight / width;
							const scaleY = this.canvasWidth / height;
							const scale = Math.min(scaleX, scaleY);
							const drawWidth = width * scale;
							const drawHeight = height * scale;
							this.ctx.drawImage(path, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
							this.ctx.restore();
						} else {
							this.ctx.drawImage(path, 0, 0, this.canvasWidth, this.canvasHeight);
						}
						this.ctx.draw(true);
					},
					fail: (err) => {
						console.error('加载历史签名失败', err);
					}
				});
			},

			// 清空画布并重置所有状态
			clear() {
				if (!this.canvasWidth || !this.canvasHeight) {
					return;
				}
				const color = this.bgColor || '#ffffff';
				this.ctx.setFillStyle && this.ctx.setFillStyle(color);
				this.ctx.fillStyle = color;
				this.ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);
				this.ctx.draw && this.ctx.draw(true);
				this.historyList = [];
				this.currentStrokePoints = [];
				this.points = [];
				this.pointQueue = [];
				if (this.rafId) {
					this.cancelAnimationFrame(this.rafId);
					this.rafId = null;
				}
				this.isDrawing = false;
			},

			// 仅清空画布内容，不重置历史记录（用于撤销重放）
			clearCanvasOnly() {
				const color = this.bgColor || '#ffffff';
				this.ctx.setFillStyle && this.ctx.setFillStyle(color);
				this.ctx.fillStyle = color;
				this.ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);
				this.ctx.draw && this.ctx.draw(true);
			},

			// 撤销：移除最后一笔，重放剩余笔画
			undo() {
				if (this.historyList.length === 0) {
					this.clear();
					return;
				}
				this.historyList.pop();
				this.clearCanvasOnly();
				if (this.lastSignatureUrl) {
					this.drawByImage(this.lastSignatureUrl);
				}
				this.isReplaying = true;
				this.historyList.forEach(strokePoints => {
					this.replayStroke(strokePoints);
				});
				this.isReplaying = false;
				if (this.historyList.length === 0 && !this.lastSignatureUrl) {
					this.clearCanvasOnly();
				}
			},

			// 重放一个笔画（点数组）
			replayStroke(pointsArray) {
				if (!pointsArray || pointsArray.length === 0) return;
				this.points = [];
				for (let i = 0; i < pointsArray.length; i++) {
					const point = pointsArray[i];
					this.points.push(point);
					if (this.points.length > 3) {
						this.points.shift();
					}
					if (this.points.length >= 2) {
						const prePoint = this.points[this.points.length - 2];
						const curPoint = this.points[this.points.length - 1];
						if (this.openSmooth) {
							this.drawSmoothLine(prePoint, curPoint);
						} else {
							this.drawNoSmoothLine(prePoint, curPoint);
						}
					}
				}
				this.ctx.draw(true);
			},

			isEmpty() {
				return this.historyList.length === 0 && !this.lastSignatureUrl;
			},

			selectColorEvent(str, color) {
				this.selectColor = str;
				this.lineColor = color;
				this.ctx.setStrokeStyle(this.lineColor)
			},

			previewCanvasImg() {
				uni.canvasToTempFilePath({
					canvasId: 'handWriting',
					fileType: 'png',
					quality: 1,
					success(res) {
						uni.previewImage({
							urls: [res.tempFilePath]
						});
					}
				});
			},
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

	/* 全局基础 */
	page {
		height: 100%;
		overflow: hidden;
		background-color: var(--color-bg);
	}

	.sign-page {
		height: 100vh;
		background-color: var(--color-bg);
		background-image:
			radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
			radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
		display: flex;
		flex-direction: column;
	}

	/* 分组容器 */
	.group {
		border-bottom: 1rpx solid var(--color-line);
		padding: 10rpx 0;
	}

	.group:last-child {
		border-bottom: none;
	}

	/* 分组标题 */
	.group-title {
		font-size: 30rpx;
		font-weight: 600;
		color: var(--color-title);
		padding: 10rpx 0 6rpx 0;
	}

	/* 应发工资行加粗 */
	.gross-row .label,
	.gross-row .value {
		font-weight: 600;
		font-size: 30rpx;
	}

	.real-salary-row {
		display: flex;
		justify-content: space-between;
		font-size: 30rpx;
		font-weight: 600;
		padding: 20rpx 0;
		border-bottom: 1rpx solid var(--color-line);
		border-top: 1rpx solid var(--color-gold);
		margin-top: 10rpx;
	}

	.real-salary-label,
	.real-salary-value {
		color: var(--color-primary);
	}

	.reminder {
		display: flex;
		padding: var(--gap-lg);
		margin-top: var(--gap-md);
		background: var(--color-gold-light);
		border: 1rpx solid var(--color-gold);
		border-radius: var(--radius-sm);
		font-size: 24rpx;
		color: #8B6C37;
		line-height: 1.6;
		text-align: justify;
	}

	.reminder-icon {
		margin-right: 12rpx;
		font-size: 32rpx;
	}

	/* 明细容器 */
	.detail-container {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow: hidden;
		background: transparent;
	}

	.detail-scroll {
		flex: 1;
		height: 0;
		min-height: 0;
		overflow: hidden;
		padding: var(--gap-lg) var(--gap-lg) 0;
		box-sizing: border-box;
	}

	/* 薪资卡片样式 */
	.detail-card {
		background: var(--color-card);
		padding: var(--gap-lg);
		border-radius: var(--radius-lg);
		margin-bottom: var(--gap-lg);
		border: 1rpx solid var(--color-line);
		box-shadow: var(--shadow-card);
	}

	.detail-header {
		display: flex;
		justify-content: space-between;
		font-size: 32rpx;
		font-weight: 600;
		padding-bottom: 20rpx;
		border-bottom: 1rpx solid var(--color-line);
		color: var(--color-title);
	}

	.detail-body .row {
		display: flex;
		justify-content: space-between;
		padding: 14rpx 0;
		border-bottom: 1rpx solid var(--color-line);
		font-size: 28rpx;
	}

	.detail-body .row .label {
		color: var(--color-body);
	}

	.detail-body .row .value {
		color: var(--color-title);
		font-weight: 500;
	}

	.loading-detail {
		display: flex;
		justify-content: center;
		padding: 80rpx 0;
		color: var(--color-placeholder);
		font-size: 28rpx;
	}

	/* 签名按钮包装器 */
	.btn-sign-wrapper {
		flex-shrink: 0;
		padding: var(--gap-lg) 32rpx 40rpx;
		background: transparent;
		display: flex;
		justify-content: center;
	}

	.btn-sign {
		width: 100%;
		background: var(--color-primary);
		color: #ffffff;
		border-radius: 48rpx;
		height: 88rpx;
		line-height: 88rpx;
		font-size: 34rpx;
		font-weight: 500;
		border: none;
		outline: none;
		box-shadow: 0 8rpx 16rpx rgba(45, 80, 62, 0.2);
		transition: all 0.2s;
	}

	.btn-sign:active {
		background: #203a2d;
		transform: translateY(2rpx);
		box-shadow: 0 4rpx 8rpx rgba(45, 80, 62, 0.2);
	}

	/* ================= 签名板样式 ================= */
	.sign-board-full {
		position: fixed;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		background: var(--color-bg);
		z-index: 999;
	}

	.wrapper {
		width: 100%;
		height: 95vh;
		margin: 40rpx 0;
		overflow: hidden;
		display: flex;
		align-content: center;
		flex-direction: row;
		justify-content: center;
		font-size: 28rpx;
	}

	.handWriting {
		background: #FFFFFF;
		width: 100%;
		height: 95vh;
	}

	.handRight {
		display: inline-flex;
		align-items: center;
	}

	.handCenter {
		border: 1rpx dashed var(--color-line);
		flex: 5;
		overflow: hidden;
		box-sizing: border-box;
	}

	.handTitle {
		transform: rotate(90deg);
		flex: 1;
		color: var(--color-body);
		font-weight: 500;
	}

	.handBtn button {
		font-size: 28rpx;
	}

	.handBtn {
		height: 95vh;
		display: inline-flex;
		flex-direction: column;
		justify-content: space-between;
		align-content: space-between;
		flex: 1;
	}

	.delBtn {
		position: absolute;
		top: 250rpx;
		left: 0rpx;
		transform: rotate(90deg);
		color: var(--color-body);
	}

	.delBtn image {
		position: absolute;
		top: 13rpx;
		left: 25rpx;
	}

	.subBtn {
		position: absolute;
		bottom: 52rpx;
		left: -3rpx;
		display: inline-flex;
		transform: rotate(90deg);
		background: var(--color-primary);
		color: #ffffff;
		margin-bottom: 30rpx;
		text-align: center;
		justify-content: center;
		box-shadow: 0 4rpx 12rpx rgba(45, 80, 62, 0.2);
	}

	.subBtn:active {
		background: #203a2d;
	}

	.previewBtn {
		position: absolute;
		top: 375rpx;
		left: 0rpx;
		transform: rotate(90deg);
		color: var(--color-body);
	}

	.undoBtn {
		position: absolute;
		top: 500rpx;
		left: 0rpx;
		transform: rotate(90deg);
		color: var(--color-body);
	}

	.closeBtn {
		position: absolute;
		top: 625rpx;
		left: 0rpx;
		transform: rotate(90deg);
		color: var(--color-body);
	}

	.black-select {
		width: 60rpx;
		height: 60rpx;
		position: absolute;
		top: 30rpx;
		left: 25rpx;
	}

	.red-select {
		width: 60rpx;
		height: 60rpx;
		position: absolute;
		top: 140rpx;
		left: 25rpx;
	}

	.color_pic {
		width: 70rpx;
		height: 70rpx;
		border-radius: 25px;
		position: absolute;
		top: 60rpx;
		left: 18rpx;
		border: 1rpx solid var(--color-line);
	}
</style>