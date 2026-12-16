<template>
	<view class="container">
		<!-- 搜索栏 -->
		<view class="filter-section">
			<view class="filter-row">
				<view class="filter-item">
					<u-search @search="handleSearch" placeholder="请输入手机号模糊搜索" v-model="searchMobile" :focus="true"
						:show-action="false"></u-search>
				</view>
				<u-button type="primary" shape="circle" @click="addEntry" :custom-style="buttonStyle.primary">
					<u-icon name="plus" size="20" color="#fff" />
					<text class="btn-text">新建</text>
				</u-button>
			</view>
		</view>

		<!-- 骨架屏 -->
		<view class="skeleton-section" v-if="loading && !list.length">
			<view class="skeleton-item" v-for="i in 3" :key="i">
				<view class="skeleton-header">
					<view class="skeleton-title" />
					<view class="skeleton-tag" />
				</view>
				<view class="skeleton-line" />
				<view class="skeleton-line" />
				<view class="skeleton-line short" />
			</view>
		</view>

		<!-- 列表 -->
		<view class="list-section" v-else>
			<scroll-view scroll-y class="list-scroll" :refresher-enabled="true" :refresher-triggered="refreshing"
				@refresherrefresh="onPullDownRefresh" @scrolltolower="loadMore">
				<view class="list-container">
					<view class="list-item" v-for="item in list" :key="item._id">
						<view class="item-header">
							<u-icon name="account" size="32" color="#2D503E" />
							<text class="item-title">{{ item.employee_name }}</text>
						</view>

						<view class="item-content">
							<view class="info-grid">
								<view class="info-item"><text class="info-label">手机号</text><text
										class="info-value">{{ item.mobile || '-' }}</text></view>
								<view class="info-item"><text class="info-label">身份证</text><text
										class="info-value">{{ maskIdCard(item.card) }}</text></view>
								<view class="info-item"><text class="info-label">性别</text><text
										class="info-value">{{ item.gender == 1 ? '男' : '女' }}</text></view>
								<view class="info-item"><text class="info-label">年龄</text><text
										class="info-value">{{ item.age }}岁</text></view>
							</view>
							<view class="item-footer" v-if="item._add_time">
								<u-icon name="clock" size="24" color="#949494" />
								<text>{{ formatDate(item._add_time, 'yyyy-MM-dd hh:mm') }}</text>
							</view>
						</view>

						<view class="item-actions">
							<u-button type="primary" size="medium" plain @click.stop="editEntry(item)">编辑</u-button>
						</view>
					</view>

					<view class="empty-wrapper" v-if="!loading && list.length === 0">
						<u-empty mode="data" text="暂无入职申请记录" color="#949494">
							<u-button type="primary" shape="circle" @click="addEntry"
								:custom-style="buttonStyle.primary">立即新建</u-button>
						</u-empty>
					</view>

					<u-loadmore v-if="hasMore && list.length > 0" :status="loadMoreStatus" :load-text="loadText"
						@loadmore="loadMore" color="#949494" />
				</view>
			</scroll-view>
		</view>

		<!-- 新增/编辑弹窗 -->
		<u-popup v-model="formDialog.show" mode="bottom" border-radius="20" height="90%" :closeable="true"
			@close="closeFormDialog" bgColor="#F8F6F1">
			<view class="form-dialog">
				<view class="form-header">
					<text class="form-title">{{ formDialog.title }}</text>
				</view>
				<scroll-view scroll-y style="max-height: 70vh;">
					<u-form :model="formData" ref="entryForm" label-position="left" label-width="200rpx">
						<u-form-item label="员工姓名" prop="employee_name" required>
							<u-input v-model="formData.employee_name" placeholder="请输入" />
						</u-form-item>
						<u-form-item label="身份证号" prop="card" required>
							<u-input v-model="formData.card" placeholder="请输入" @blur="onCardBlur" />
						</u-form-item>

						<u-form-item label="身份证照片" prop="id_card_front" required>
							<view class="idcard-upload">
								<RboyUploadSfz :obverseUrl="formData.id_card_front" :reverseUrl="formData.id_card_back"
									@selectChange="onIdCardSelect" @del="onIdCardDel" />
							</view>
						</u-form-item>

						<u-form-item label="手机号" prop="mobile" required>
							<u-input v-model="formData.mobile" placeholder="请输入" />
						</u-form-item>
						<u-form-item label="性别" prop="gender">
							<text class="readonly-text">{{ formData.gender == 1 ? '男' : '女' }}</text>
						</u-form-item>
						<u-form-item label="出生日期" prop="birth_date">
							<u-input v-model="formData.birth_date" disabled placeholder="自动识别" />
						</u-form-item>
						<u-form-item label="年龄" prop="age">
							<u-input v-model="formData.age" disabled placeholder="自动识别" type="number" />
						</u-form-item>
						<u-form-item label="银行卡号" prop="bank_card">
							<u-input v-model="formData.bank_card" placeholder="请输入" @blur="validateBankCard" />
						</u-form-item>
						<u-form-item label="银行名称" prop="bank_id">
							<u-input v-model="formData.bank_id_label" disabled placeholder="自动识别" />
						</u-form-item>
						<u-form-item label="开户地" prop="location_id">
							<u-input-select v-model="formData.location_id" :options="locationOptions"
								placeholder="请选择开户地" panel-title="选择开户地" clearable />
						</u-form-item>
						<u-form-item label="民族" prop="nation_id" required>
							<u-input-select v-model="formData.nation_id" :options="nationOptions" placeholder="请选择民族"
								panel-title="选择民族" clearable />
						</u-form-item>
						<u-form-item label="学历" prop="educational_id" required>
							<u-select v-model="selectVisible.edu" :list="eduOptions"
								@confirm="(e) => onSelectConfirm(e, 'educational_id')" />
							<u-input v-model="formData.educational_id_label" type="select" placeholder="请选择学历"
								@click="selectVisible.edu = true" />
						</u-form-item>
						<u-form-item label="购买保险" prop="insurance_id" required>
							<u-radio-group v-model="formData.insurance_id">
								<u-radio name="">是</u-radio>
								<u-radio name="06">否</u-radio>
							</u-radio-group>
						</u-form-item>
						<u-form-item label="住宿" prop="stay" required>
							<u-radio-group v-model="formData.stay">
								<u-radio :name="1">是</u-radio>
								<u-radio :name="2">否</u-radio>
							</u-radio-group>
						</u-form-item>
						<u-form-item label="身份证有效期" prop="expiration_date" required>
							<u-input v-model="formData.expiration_date" placeholder="例如 2025-12-31" />
						</u-form-item>
						<u-form-item label="户口所在地" prop="card_location" required>
							<u-input v-model="formData.card_location" type="textarea" />
						</u-form-item>
						<u-form-item label="现住地址" prop="current_address" required>
							<u-input v-model="formData.current_address" type="textarea" />
						</u-form-item>
						<u-form-item label="紧急联系人姓名" prop="emergency_contact" required>
							<u-input v-model="formData.emergency_contact" />
						</u-form-item>
						<u-form-item label="紧急联系人电话" prop="emergency_mobile" required>
							<u-input v-model="formData.emergency_mobile" />
						</u-form-item>
						<u-form-item label="婚姻状况" prop="marital_status" required>
							<u-radio-group v-model="formData.marital_status">
								<u-radio :name="1">已婚</u-radio>
								<u-radio :name="2">未婚</u-radio>
							</u-radio-group>
						</u-form-item>
						<u-form-item label="无犯罪证明" prop="no_crime" required>
							<u-radio-group v-model="formData.no_crime">
								<u-radio :name="1">有</u-radio>
								<u-radio :name="2">无</u-radio>
							</u-radio-group>
						</u-form-item>
						<u-form-item label="家庭成员" prop="comment">
							<u-input v-model="formData.comment" type="textarea" />
						</u-form-item>
						<u-form-item label="期望薪资" prop="expected_salary">
							<u-input v-model="formData.expected_salary" type="number" placeholder="请输入期望薪资" />
						</u-form-item>
						<u-form-item label="介绍人" prop="internal_name">
							<u-input v-model="formData.internal_name" placeholder="请输入介绍人" />
						</u-form-item>

						<u-form-item label="头像" prop="avatar">
							<uni-file-picker v-model="avatarFileList" :auto-upload="false" :limit="1"
								file-mediatype="image" :max-size="1*1024*1024"
								@select="(e) => onFileSelect(e, 'avatar')" @delete="(e) => onAvatarRemove(e)"
								@fail="onFileUploadFail" :dir="avatarDir">
								<view class="custom-upload-btn">
									<u-icon name="camera" size="28" color="#2D503E" />
									<text class="btn-text">上传头像</text>
								</view>
							</uni-file-picker>
						</u-form-item>

						<u-form-item label="证明文件(健康证、学历证、技工证等)" prop="file_attachments">
							<view class="file-upload-container">
								<uni-file-picker :value="attachFiles" @input="(val) => onAttachInput(val)"
									file-mediatype="all" :auto-upload="false" :limit="9"
									@select="(e) => onFileSelect(e, 'attachment')" :dir="fileDir"
									@delete="(e) => onAttachRemove(e)" @fail="onFileUploadFail">
								</uni-file-picker>

								<view class="file-list" v-if="attachFiles.length">
									<view class="file-item" v-for="(file, index) in attachFiles"
										:key="file.uuid || index">
										<view class="file-info" @click="previewFile(file)">
											<u-icon name="file-text" size="30" color="#2D503E" />
											<text
												class="file-name">{{ file.name || getFileNameFromUrl(file.url) }}</text>
										</view>
									</view>
								</view>
							</view>
						</u-form-item>
					</u-form>
				</scroll-view>
				<view class="popup-btns">
					<u-button @click="closeFormDialog" shape="circle">取消</u-button>
					<u-button shape="circle" @click="submitForm" :customStyle="{												  
											  background: '#E8F0EC',
											  color: '#2D503E',
											  border: 'none'
											}">
						保存
					</u-button>
				</view>
			</view>
		</u-popup>

		<!-- 文件预览弹窗 -->
		<file-preview-dialog :value="filePreview.show" :file-data="filePreview.data"
			@filePreviewClose="filePreviewClose" @download-file="downloadFile" />
	</view>
</template>

<script>
	import uInputSelectVue from '@/components/u-input-select/u-input-select.vue';
	import FilePreviewDialog from '@/components/file-preview-dialog/file-preview-dialog.vue';
	import RboyUploadSfz from '@/components/Rboy-upload-sfz/Rboy-upload-sfz.vue';

	export default {
		components: {
			uInputSelectVue,
			FilePreviewDialog,
			RboyUploadSfz
		},
		data() {
			return {
				buttonStyle: {
					primary: {
						height: '64rpx',
						padding: '0 24rpx',
						background: '#2D503E',
						border: 'none'
					}
				},
				searchMobile: '',
				company_id: '',
				list: [],
				loading: false,
				refreshing: false,
				pagination: {
					pageIndex: 1,
					pageSize: 10,
					total: 0
				},
				hasMore: true,
				loadMoreStatus: 'loadmore',
				loadText: {
					loadmore: '点击加载更多',
					loading: '正在加载...',
					nomore: '没有更多了'
				},
				avatarDir: '/entry-forms/avatar',
				fileDir: '/entry-forms/file',
				formDialog: {
					show: false,
					title: ''
				},
				formData: {
					stay: 1,
					marital_status: 2,
					no_crime: 2,
					employee_name: '',
					card: '',
					company_id: '',
					openid: '',
					mobile: '',
					gender: 1,
					age: '',
					birth_date: '',
					birth_month: '',
					bank_card: '',
					bank_id: '',
					bank_id_label: '',
					location_id: '',
					nation_id: '',
					educational_id: '',
					educational_id_label: '',
					expiration_date: '',
					card_location: '',
					current_address: '',
					emergency_contact: '',
					emergency_mobile: '',
					comment: '',
					avatar: '',
					file_attachments: [],
					id_card_front: '',
					id_card_back: '',
					expected_salary: '',
					internal_name: '',
					insurance_id: '',
				},
				formRules: {
					employee_name: {
						required: true,
						message: '请输入员工姓名'
					},
					card: [{
							required: true,
							message: '请输入身份证号'
						},
						{
							validator: vk.pubfn.validator('card'),
							message: '身份证格式错误',
							trigger: 'blur'
						}
					],
					id_card_front: {
						required: true,
						message: '请上传身份证正面'
					},
					mobile: [{
							required: true,
							message: '请输入手机号'
						},
						{
							validator: vk.pubfn.validator('mobile'),
							message: '手机号格式错误',
							trigger: 'blur'
						}
					],
					nation_id: {
						required: true,
						message: '请选择民族'
					},
					educational_id: {
						required: true,
						message: '请选择学历'
					},
					stay: {
						required: true,
						message: '请选择住宿'
					},
					expiration_date: {
						required: true,
						message: '请输入身份证有效期'
					},
					card_location: {
						required: true,
						message: '请输入户口所在地'
					},
					current_address: {
						required: true,
						message: '请输入现住址'
					},
					emergency_contact: {
						required: true,
						message: '请输入紧急联系人姓名'
					},
					emergency_mobile: [{
							required: true,
							message: '请输入紧急联系人电话'
						},
						{
							validator: vk.pubfn.validator('mobile'),
							message: '手机号格式错误',
							trigger: 'blur'
						}
					],
					marital_status: {
						required: true,
						message: '请选择婚姻状况'
					},
					no_crime: {
						required: true,
						message: '请选择无犯罪证明'
					}
				},
				avatarFileList: [],
				attachFiles: [],
				selectVisible: {
					location: false,
					nation: false,
					edu: false
				},
				genderOptions: [{
					value: 1,
					label: '男'
				}, {
					value: 2,
					label: '女'
				}],
				bankOptions: [],
				locationOptions: [],
				nationOptions: [],
				eduOptions: [],
				filePreview: {
					show: false,
					data: {
						url: '',
						name: '',
						type: '',
						size: 0,
						createTime: null
					}
				}
			};
		},
		async onLoad(options) {
			this.company_id = uni.getStorageSync('company_id') || '';
			await Promise.all([this.loadOptions(), this.loadList(true)]);
		},
		onReady() {
			this.$refs.entryForm.setRules(this.formRules);
		},
		methods: {
			async loadOptions() {
				try {
					const [banks, locations, nations, edus] = await Promise.all([
						vk.callFunction({
							url: 'admin/hrm/bank/pub/getList',
							data: {
								pageSize: 1000
							}
						}),
						vk.callFunction({
							url: 'admin/hrm/banklocation/pub/getList',
							data: {
								pageSize: 1000
							}
						}),
						vk.callFunction({
							url: 'admin/hrm/nation/pub/getList',
							data: {
								pageSize: 1000
							}
						}),
						vk.callFunction({
							url: 'admin/hrm/educational/pub/getList',
							data: {
								pageSize: 1000
							}
						})
					]);
					if (banks.code === 0) this.bankOptions = banks.rows.map(v => ({
						value: v.bank_id,
						label: v.bank_name
					}));
					if (locations.code === 0) this.locationOptions = locations.rows.map(v => ({
						value: v.location_id,
						label: v.location_name
					}));
					if (nations.code === 0) this.nationOptions = nations.rows.map(v => ({
						value: v._id,
						label: v.name
					}));
					if (edus.code === 0) this.eduOptions = edus.rows.map(v => ({
						value: v.educational_id,
						label: v.educational_name
					}));
				} catch (err) {
					console.error('加载选项数据失败：', err);
				}
			},
			onSelectConfirm(e, fieldKey) {
				if (e && e[0]) {
					const selected = e[0];
					this.formData[fieldKey] = selected.value;
					this.formData[fieldKey + '_label'] = selected.label;
				}
				this.selectVisible[fieldKey] = false;
			},
			async loadList(reset = true) {
				const userCenter = await vk.userCenter.code2SessionWeixin({
					needLogin: false
				});
				this.formData.openid = userCenter.openid;
				if (reset) this.pagination.pageIndex = 1;
				if (reset && !this.loading) this.loading = true;
				if (vk.pubfn.isNull(this.formData.openid) && vk.pubfn.isNull(this.searchMobile)) return;

				try {
					let res = await vk.callFunction({
						url: 'admin/hrm/entry-forms/pub/getList',
						title: '请求中...',
						data: {
							pageIndex: this.pagination.pageIndex,
							pageSize: this.pagination.pageSize,
							openid: this.formData.openid,
							mobile: this.searchMobile
						}
					});
					this.loading = false;
					this.refreshing = false;
					if (res.code !== 0) return uni.showToast({
						title: res.message || '加载失败',
						icon: 'none'
					});
					const rows = res.rows || [];
					this.list = reset ? rows : [...this.list, ...rows];
					this.pagination.total = res.total || 0;
					this.hasMore = this.list.length < this.pagination.total;
					this.loadMoreStatus = this.hasMore ? 'loadmore' : 'nomore';
				} catch (err) {
					console.error(err);
					uni.showToast({
						title: '网络错误',
						icon: 'none'
					});
					this.loading = false;
					this.refreshing = false;
				}
			},
			handleSearch() {
				this.loadList(true);
			},
			loadMore() {
				if (!this.hasMore || this.loadMoreStatus === 'loading' || this.loading) return;
				this.loadMoreStatus = 'loading';
				this.pagination.pageIndex++;
				this.loadList(false);
			},
			onPullDownRefresh() {
				this.refreshing = true;
				this.loadList(true);
			},
			maskIdCard(card) {
				if (!card) return '-';
				return card.substring(0, 6) + '********' + card.substring(card.length - 4);
			},
			formatDate(ts, fmt) {
				return vk.pubfn.timeFormat(ts, fmt);
			},
			async onCardBlur() {
				const userCenter = await vk.userCenter.code2SessionWeixin({
					needLogin: false
				});
				this.formData.openid = userCenter.openid;
				this.formData.card = this.formData.card.toLocaleUpperCase();
				const res = vk.myfn.test1(this.formData.card);
				if (res.code === 0) {
					this.formData.gender = res.data.sex;
					this.formData.age = res.data.age;
					this.formData.birth_month = res.data.month;
					this.formData.birth_date = res.data.birthday;
				}
			},
			async validateBankCard() {
				const cardNo = this.formData.bank_card;
				if (!cardNo) return;
				const res = await vk.request({
					method: 'get',
					url: 'https://ccdcapi.alipay.com/validateAndCacheCardInfo.json',
					data: {
						cardNo,
						cardBinCheck: true
					}
				});
				if (res.bank) {
					this.formData.bank_id = res.bank;
					const bank = this.bankOptions.find(b => b.value == res.bank);
					this.formData.bank_id_label = bank ? bank.label : res.bank;
				} else {
					uni.showToast({
						title: '银行卡号不正确',
						icon: 'none'
					});
				}
			},
			addEntry() {
				this.formDialog.title = '新建入职申请';
				this.formData = {
					stay: 1,
					marital_status: 2,
					no_crime: 2,
					employee_name: '',
					card: '',
					company_id: this.company_id,
					openid: '',
					mobile: '',
					gender: 1,
					age: '',
					birth_date: '',
					birth_month: '',
					bank_card: '',
					bank_id: '',
					bank_id_label: '',
					location_id: '',
					nation_id: '',
					educational_id: '',
					educational_id_label: '',
					expiration_date: '',
					card_location: '',
					current_address: '',
					emergency_contact: '',
					emergency_mobile: '',
					comment: '',
					avatar: '',
					file_attachments: [],
					id_card_front: '',
					id_card_back: '',
					expected_salary: '',
					internal_name: '',
					insurance_id: '',
				};
				this.avatarFileList = [];
				this.attachFiles = [];
				this.formDialog.show = true;
				this.$nextTick(() => {
					this.$refs.entryForm.setRules(this.formRules);
				});
			},
			editEntry(item) {
				this.formDialog.title = '编辑入职申请';
				this.formData = JSON.parse(JSON.stringify(item));
				this.formData.company_id = this.company_id || this.formData.company_id;
				if (!this.formData.id_card_front) this.formData.id_card_front = '';
				if (!this.formData.id_card_back) this.formData.id_card_back = '';

				const bank = this.bankOptions.find(b => b.value == this.formData.bank_id);
				this.formData.bank_id_label = bank ? bank.label : this.formData.bank_id;
				const edu = this.eduOptions.find(e => e.value == this.formData.educational_id);
				if (edu) this.formData.educational_id_label = edu.label;

				if (item.file_attachments && Array.isArray(item.file_attachments)) {
					this.attachFiles = item.file_attachments.map((url, index) => ({
						url,
						name: this.getFileNameFromUrl(url),
						uuid: index
					}));
				} else {
					this.attachFiles = [];
				}
				if (this.formData.avatar) {
					this.avatarFileList = [{
						url: this.formData.avatar,
						name: this.getFileNameFromUrl(this.formData.avatar)
					}];
				} else {
					this.avatarFileList = [];
				}
				this.formDialog.show = true;
				this.$nextTick(() => {
					this.$refs.entryForm.setRules(this.formRules);
				});
			},
			async submitForm() {
				this.$refs.entryForm.validate(async valid => {
					if (!valid) return;

					if (!this.formData.id_card_front) {
						uni.showToast({
							title: '请上传身份证正面',
							icon: 'none'
						});
						return;
					}
					if (!this.formData.id_card_back) {
						uni.showToast({
							title: '请上传身份证反面',
							icon: 'none'
						});
						return;
					}

					const action = this.formData._id ? 'admin/hrm/entry-forms/pub/update' :
						'admin/hrm/entry-forms/pub/add';
					const data = {
						...this.formData
					};
					data.expected_salary = data.expected_salary ? Number(data.expected_salary) : null;
					data.file_attachments = this.attachFiles.map(f => f.url);
					data.avatar = this.avatarFileList.length ? this.avatarFileList[0].url : '';
					delete data.bank_id_label;
					delete data.educational_id_label;
					delete data._add_time;
					delete data._update_time;

					vk.confirm('所填内容将作为合同的重要依据,请务必仔细核对,尤其是身份证号、手机号码、户口所在地和现住地址,确保填写准确、清楚、详细！', '温馨提示',
						'继续', '返回', async (e) => {
							if (e.confirm) {
								const res = await vk.callFunction({
									title: '请求中...',
									url: action,
									data
								});
								if (res.code === 0) {
									uni.showToast({
										title: '保存成功',
										icon: 'success'
									});
									this.formDialog.show = false;
									this.loadList(true);
								} else {
									uni.showToast({
										title: res.message || '保存失败',
										icon: 'none'
									});
								}
							}
						});
				});
			},
			deleteEntry(item) {
				uni.showModal({
					title: '提示',
					content: '确定删除该条记录吗？',
					success: async modal => {
						if (modal.confirm) {
							const res = await vk.callFunction({
								url: 'admin/hrm/entry-forms/pub/delete',
								data: {
									_id: item._id
								}
							});
							if (res.code === 0) {
								uni.showToast({
									title: '删除成功'
								});
								this.loadList(true);
							} else {
								uni.showToast({
									title: res.message,
									icon: 'none'
								});
							}
						}
					}
				});
			},
			closeFormDialog() {
				this.formDialog.show = false;
				this.$nextTick(() => {
					this.$refs.entryForm.setRules(this.formRules);
				});
			},

			async onFileSelect(e, fileType) {
				if (!e.tempFilePaths || e.tempFilePaths.length === 0) return;
				try {
					uni.showLoading({
						title: '上传中...',
						mask: true
					});
					for (let i = 0; i < e.tempFilePaths.length; i++) {
						const tempFilePath = e.tempFilePaths[i];
						const fileInfo = e.tempFiles[i] || {};
						const fileName = fileInfo.name || this.getFileNameFromPath(tempFilePath);
						const fileSize = fileInfo.size || 0;
						const timestamp = Date.now();
						const random = Math.floor(Math.random() * 10000);
						const ext = fileName.split('.').pop() || 'file';
						const dirPath = fileType === 'avatar' ? `public${this.avatarDir}` : `public${this.fileDir}`;
						const cloudPath = `${dirPath}/${timestamp}_${random}.${ext}`;

						const uploadOptionsRes = await vk.callFunction({
							url: 'common/pub/getUploadFileOptions/index',
							data: {
								cloudPath
							}
						});
						if (uploadOptionsRes.code !== 0) throw new Error(uploadOptionsRes.msg || '获取上传参数失败');

						await new Promise((resolve, reject) => {
							uni.uploadFile({
								...uploadOptionsRes.rows.uploadFileOptions,
								filePath: tempFilePath,
								name: 'file',
								success: (res) => {
									if (res.statusCode === 200) resolve(res);
									else reject(new Error(`上传失败: ${res.statusCode}`));
								},
								fail: reject
							});
						});

						const fileUrl = `https://tdhstorage.cntdh.net/${cloudPath}`;

						if (fileType === 'avatar') {
							const avatarItem = {
								name: fileName,
								size: fileSize,
								url: fileUrl,
								fileID: cloudPath,
								path: fileUrl,
								cloudPath,
								ext
							};
							this.avatarFileList = [avatarItem];
							this.formData.avatar = fileUrl;
						} else {
							const attachItem = {
								name: fileName,
								size: fileSize,
								url: fileUrl,
								fileID: cloudPath,
								path: fileUrl,
								cloudPath,
								ext,
								uuid: `${timestamp}_${random}`
							};
							this.attachFiles.push(attachItem);
						}
					}
					uni.hideLoading();
					uni.showToast({
						title: '上传成功',
						icon: 'success'
					});
				} catch (error) {
					uni.hideLoading();
					console.error('文件上传失败:', error);
					uni.showToast({
						title: '上传失败: ' + (error.message || '未知错误'),
						icon: 'none'
					});
				}
			},

			async onIdCardSelect(e) {
				const {
					name,
					tempFilePath,
					tempFile
				} = e;
				if (!tempFilePath) return;
				try {
					uni.showLoading({
						title: '上传中...',
						mask: true
					});
					const fileName = tempFile?.name || this.getFileNameFromPath(tempFilePath);
					const ext = fileName.split('.').pop() || 'png';
					const timestamp = Date.now();
					const random = Math.floor(Math.random() * 10000);
					const dirPath = 'public/entry-forms/idcard';
					const cloudPath = `${dirPath}/${timestamp}_${random}.${ext}`;

					const uploadOptionsRes = await vk.callFunction({
						url: 'common/pub/getUploadFileOptions/index',
						data: {
							cloudPath
						}
					});
					if (uploadOptionsRes.code !== 0) throw new Error(uploadOptionsRes.msg || '获取上传参数失败');

					await new Promise((resolve, reject) => {
						uni.uploadFile({
							...uploadOptionsRes.rows.uploadFileOptions,
							filePath: tempFilePath,
							name: 'file',
							success: (res) => {
								if (res.statusCode === 200) resolve(res);
								else reject(new Error(`上传失败: ${res.statusCode}`));
							},
							fail: reject
						});
					});

					const fileUrl = `https://tdhstorage.cntdh.net/${cloudPath}`;
					if (name === 'obverse') this.formData.id_card_front = fileUrl;
					else this.formData.id_card_back = fileUrl;

					uni.hideLoading();
					uni.showToast({
						title: '上传成功',
						icon: 'success'
					});
				} catch (error) {
					uni.hideLoading();
					console.error('身份证上传失败:', error);
					uni.showToast({
						title: '上传失败',
						icon: 'none'
					});
				}
			},

			async onIdCardDel(e) {
				const {
					name
				} = e;
				const url = name === 'obverse' ? this.formData.id_card_front : this.formData.id_card_back;
				if (name === 'obverse') this.formData.id_card_front = '';
				else this.formData.id_card_back = '';
				if (url) {
					try {
						await vk.myfn.deleteFile({
							url
						});
					} catch (err) {
						console.error('删除云文件失败:', err);
					}
				}
				uni.showToast({
					title: '删除成功',
					icon: 'success'
				});
			},

			getFileNameFromPath(filePath) {
				if (!filePath) return '未命名文件';
				const parts = filePath.split('/');
				return parts[parts.length - 1];
			},

			async onAvatarRemove(e) {
				const cloudPath = e.tempFile?.url || this.formData.avatar;
				if (cloudPath) {
					await vk.myfn.deleteFile(e.tempFile);
					console.log('删除云文件:', cloudPath);
				}
				this.formData.avatar = '';
				this.avatarFileList = [];
			},

			onAttachInput(val) {
				if (Array.isArray(val) && val.length > 0) {
					const hasTempPath = val.some(file => file.url && (file.url.startsWith('http://tmp/') || file.url
						.startsWith('blob:')));
					if (hasTempPath) return;
				}
				this.attachFiles = val;
			},

			async onAttachRemove(e) {
				try {
					const index = e.index;
					const fileToDelete = this.attachFiles[index];
					if (fileToDelete && fileToDelete.url) {
						await vk.myfn.deleteFile(fileToDelete);
					}
					if (index !== undefined && index >= 0 && index < this.attachFiles.length) {
						this.attachFiles.splice(index, 1);
					}
					uni.showToast({
						title: '删除成功',
						icon: 'success'
					});
				} catch (error) {
					console.error('删除文件失败:', error);
					uni.showToast({
						title: '删除失败',
						icon: 'none'
					});
				}
			},

			onFileUploadFail(err) {
				console.error('文件上传失败:', err);
				uni.showToast({
					title: '上传失败',
					icon: 'none'
				});
			},

			previewFile(file) {
				if (!file?.url) {
					uni.showToast({
						title: '文件地址无效',
						icon: 'none'
					});
					return;
				}
				this.filePreview.data = {
					url: file.url,
					name: file.name || this.getFileNameFromUrl(file.url),
					type: this.getFileType(file),
					size: file.size || 0,
					createTime: null
				};
				this.filePreview.show = true;
			},
			downloadFile(file) {
				if (!file?.url) {
					uni.showToast({
						title: '文件地址无效',
						icon: 'none'
					});
					return;
				}
				uni.downloadFile({
					url: file.url,
					success: (res) => {
						if (res.statusCode === 200) {
							uni.saveFile({
								tempFilePath: res.tempFilePath,
								success: () => uni.showToast({
									title: '下载成功',
									icon: 'success'
								}),
								fail: () => uni.showToast({
									title: '保存失败',
									icon: 'none'
								})
							});
						}
					},
					fail: () => uni.showToast({
						title: '下载失败',
						icon: 'none'
					})
				});
			},
			filePreviewClose() {
				this.filePreview.show = false;
			},
			getFileType(file) {
				const name = file.name || '';
				if (/\.(pdf)$/i.test(name)) return 'pdf';
				if (/\.(doc|docx|xls|xlsx|ppt|pptx)$/i.test(name)) return 'office';
				if (/\.(png|jpg|jpeg|gif|bmp|webp)$/i.test(name)) return 'image';
				return 'other';
			},
			beautifyFileName(fileName) {
				if (!fileName) return '未知文件';
				const lastDotIndex = fileName.lastIndexOf('.');
				let nameWithoutExt = fileName;
				let ext = '';
				if (lastDotIndex > 0) {
					nameWithoutExt = fileName.substring(0, lastDotIndex);
					ext = fileName.substring(lastDotIndex);
				}
				if (nameWithoutExt.length > 20) {
					const start = nameWithoutExt.substring(0, 8);
					const end = nameWithoutExt.substring(nameWithoutExt.length - 8);
					nameWithoutExt = `${start}...${end}`;
				}
				return nameWithoutExt + ext;
			},
			getFileNameFromUrl(url) {
				if (!url) return '未知文件';
				const clean = url.split(/[?#]/)[0];
				let fileName = clean.split('/').pop() || '未知文件';
				return this.beautifyFileName(fileName);
			}
		}
	};
</script>

<style lang="scss" scoped>
	/* ============================================================
	   高端餐饮 · Fine Dining 主题变量
	============================================================ */
	:root {
		--color-primary: #2D503E;
		--color-primary-light: #E8F0EC;
		--color-gold: #B89D6A;
		--color-gold-light: #F6F1E8;
		--color-bg: #F8F6F1;
		--color-card: #FFFFFF;
		--color-title: #222222;
		--color-body: #555555;
		--color-placeholder: #949494;
		--color-line: #E4E1D9;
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
		padding-bottom: 20rpx;
	}

	/* 筛选区 */
	.filter-section {
		background: transparent;
		padding: var(--gap-lg) var(--gap-lg) var(--gap-sm);
		margin-bottom: 0;

		.filter-row {
			display: flex;
			align-items: center;
			justify-content: space-between;

			.filter-item {
				flex: 1;
				margin-right: var(--gap-md);

				::v-deep .u-search {
					border-radius: 38rpx !important;
					border: 1rpx solid var(--color-gold) !important;
					background: transparent !important;

					.u-search__content {
						background: transparent !important;
						border: none !important;
					}
				}
			}
		}
	}

	/* 骨架屏 */
	.skeleton-section {
		padding: 0 var(--gap-lg);

		.skeleton-item {
			background: var(--color-card);
			border-radius: var(--radius-md);
			padding: var(--gap-lg);
			margin-bottom: var(--gap-md);
			box-shadow: var(--shadow-card);
			border: 1rpx solid var(--color-line);

			.skeleton-header {
				display: flex;
				justify-content: space-between;
				margin-bottom: var(--gap-lg);

				.skeleton-title {
					width: 60%;
					height: 32rpx;
					background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
					background-size: 200% 100%;
					animation: skeleton-loading 1.4s infinite;
					border-radius: 8rpx;
				}

				.skeleton-tag {
					width: 80rpx;
					height: 32rpx;
					background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
					background-size: 200% 100%;
					animation: skeleton-loading 1.4s infinite;
					border-radius: 16rpx;
				}
			}

			.skeleton-line {
				height: 24rpx;
				background: linear-gradient(90deg, #E6E2D8 25%, #F4F0E7 50%, #E6E2D8 75%);
				background-size: 200% 100%;
				animation: skeleton-loading 1.4s infinite;
				border-radius: 6rpx;
				margin-bottom: 16rpx;

				&.short {
					width: 70%;
				}
			}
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

	/* 列表区 */
	.list-section {
		.list-scroll {
			height: calc(100vh - 120rpx);
		}

		.list-container {
			padding: 0 var(--gap-lg);

			.list-item {
				background: var(--color-card);
				margin-bottom: var(--gap-lg);
				padding: var(--gap-lg);
				border-radius: var(--radius-md);
				box-shadow: var(--shadow-card);
				border: 1rpx solid var(--color-line);
				position: relative;
				overflow: hidden;
				transition: all 0.22s ease;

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
					background: #FFFEFB;
					transform: translateY(2rpx);
					box-shadow: var(--shadow-hover);
				}

				.item-header {
					display: flex;
					align-items: center;
					margin-bottom: var(--gap-md);
					padding-bottom: var(--gap-sm);
					border-bottom: 1rpx solid var(--color-line);

					.item-title {
						font-size: 32rpx;
						font-weight: 600;
						color: var(--color-title);
						margin-left: 12rpx;
					}
				}

				.item-content {
					.info-grid {
						display: flex;
						flex-wrap: wrap;

						.info-item {
							width: 50%;
							margin-bottom: 16rpx;
							display: flex;

							.info-label {
								font-size: 26rpx;
								color: var(--color-placeholder);
								width: 120rpx;
							}

							.info-value {
								font-size: 28rpx;
								color: var(--color-title);
								font-weight: 500;
							}
						}
					}

					.item-footer {
						display: flex;
						justify-content: flex-end;
						align-items: center;
						gap: 6rpx;
						font-size: 24rpx;
						color: var(--color-placeholder);
					}
				}

				.item-actions {
					display: flex;
					justify-content: flex-end;
					margin-top: var(--gap-lg);
					padding-top: var(--gap-md);
					border-top: 1rpx solid var(--color-line);
					gap: var(--gap-md);

					::v-deep .u-button {
						min-width: 120rpx;
						height: 60rpx;
						font-size: 24rpx;
						font-weight: 500;
						border-color: var(--color-primary) !important;
						color: var(--color-primary) !important;
					}
				}
			}
		}
	}

	/* ============================================================
	   弹窗表单样式
	============================================================ */
	.form-dialog {
		background: var(--color-bg);
		border-radius: var(--radius-lg) var(--radius-lg) 0 0;
		padding: 0 30rpx;
		height: 100%;
		display: flex;
		flex-direction: column;

		.form-header {
			padding: var(--gap-xl) 0 var(--gap-md);
			text-align: center;
			border-bottom: 1rpx solid var(--color-line);
			flex-shrink: 0;

			.form-title {
				font-size: 36rpx;
				font-weight: 600;
				color: var(--color-title);
				letter-spacing: 1rpx;
			}
		}

		scroll-view {
			flex: 1;
			height: 0;
			background: var(--color-bg);
		}

		::v-deep .u-form-item {
			margin-bottom: 30rpx;

			.u-form-item__body {
				flex-direction: row;
				align-items: flex-start;
			}

			.u-form-item__label {
				width: 160rpx;
				text-align: right;
				padding-right: 20rpx;
				box-sizing: border-box;
				font-size: 28rpx;
				font-weight: 500;
				color: var(--color-title);
				line-height: 1.4;
			}

			.u-form-item__content {
				flex: 1;
			}
		}

		::v-deep .u-radio-group {
			display: flex;
			flex-wrap: wrap;
			gap: 30rpx;
			align-items: center;

			.u-radio {
				margin-right: 0;
			}
		}

		.popup-btns {
			display: flex;
			gap: 30rpx;
			padding: var(--gap-md) 0 var(--gap-xl);
			justify-content: flex-end;
			border-top: 1rpx solid var(--color-line);
			background: var(--color-bg);
			flex-shrink: 0;
		}

		.readonly-text {
			font-size: 28rpx;
			color: var(--color-primary);
			font-weight: 600;
		}
	}

	/* 身份证上传容器 */
	.idcard-upload {
		width: 90%;

		::v-deep .Rboy-box {
			flex-wrap: wrap;
			gap: 20rpx;
		}

		::v-deep .Rboy-obverse,
		::v-deep .Rboy-reverse {
			width: 100% !important;
		}

		::v-deep .obverseimg,
		::v-deep .reverseimg {
			width: 100% !important;
		}
	}

	/* 文件上传样式 */
	.file-upload-container {
		width: 100%;

		.custom-upload-btn {
			display: inline-flex;
			align-items: center;
			padding: 12rpx 24rpx;
			background: #FFFEFB;
			border: 1rpx dashed var(--color-gold);
			border-radius: 8rpx;
			margin-bottom: 20rpx;

			.btn-text {
				margin-left: 8rpx;
				font-size: 28rpx;
				color: var(--color-primary);
			}
		}

		.file-list {
			margin-top: 20rpx;

			.file-item {
				display: flex;
				justify-content: space-between;
				align-items: center;
				padding: 20rpx;
				margin-bottom: 16rpx;
				background: #FFFEFB;
				border-radius: 8rpx;
				border: 1rpx solid var(--color-line);

				.file-info {
					display: flex;
					align-items: center;
					flex: 1;
					min-width: 0;
					overflow: hidden;

					.u-icon {
						flex-shrink: 0;
					}

					.file-name {
						flex: 1;
						min-width: 0;
						display: block;
						overflow: hidden;
						white-space: nowrap;
						text-overflow: ellipsis;
						margin-left: 12rpx;
						font-size: 28rpx;
						color: var(--color-title);
					}
				}
			}
		}
	}
</style>