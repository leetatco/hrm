<template>
	<view class="container">
		<!-- 筛选区域 -->
		<view class="filter-section">
			<view class="filter-row">
				<view class="filter-item">
					<u-dropdown ref="statusFilter" active-color="#2D503E">
						<u-dropdown-item :title="getStatusTitle()" @change="handleStatusChange"
							v-model="queryForm1.formData.status" :options="statusOptions"></u-dropdown-item>
					</u-dropdown>
				</view>
				<view class="add-button-wrapper">
					<u-button type="primary" shape="circle" size="medium" :plain="false" @click="addBtn"
						:custom-style="buttonStyle.primary">
						<u-icon name="plus" size="20" color="#fff"></u-icon>
						<text class="btn-text">新建</text>
					</u-button>
				</view>
			</view>
		</view>

		<!-- 统计卡片区域 -->
		<view class="stats-cards">
			<view class="stat-card total" @click="handleStatusChange('')">
				<text class="stat-number">{{ totalCount }}</text>
				<text class="stat-label">全部申请</text>
			</view>
			<view class="stat-card draft" @click="handleStatusChange('draft')">
				<text class="stat-number">{{ draftCount }}</text>
				<text class="stat-label">草稿</text>
			</view>
			<view class="stat-card pending" @click="handleStatusChange('pending')">
				<text class="stat-number">{{ pendingCount }}</text>
				<text class="stat-label">待处理</text>
			</view>
		</view>

		<!-- 加载状态 - 骨架屏 -->
		<view class="skeleton-section" v-if="loading && !formSchema">
			<view class="skeleton-item" v-for="i in 3" :key="i">
				<view class="skeleton-header">
					<view class="skeleton-title"></view>
					<view class="skeleton-tag"></view>
				</view>
				<view class="skeleton-line"></view>
				<view class="skeleton-line"></view>
				<view class="skeleton-line short"></view>
			</view>
		</view>

		<!-- 列表数据 -->
		<view class="list-section" v-else>
			<scroll-view scroll-y class="list-scroll" :refresher-enabled="true" :refresher-triggered="refreshing"
				@refresherrefresh="onPullDownRefresh" @scrolltolower="loadMore">
				<view class="list-container">
					<view class="list-item" v-for="(item, index) in tableData" :key="index">
						<view class="item-header">
							<view class="title-wrapper">
								<u-icon name="account" size="32" color="#2D503E"></u-icon>
								<text class="item-title">
									{{ getTransferTypeLabel(item.form_data?.transfer_type) }}
								</text>
							</view>
							<!-- 原生标签深度覆盖 -->
							<view class="status-tag" :class="'tag-' + item.status">
								{{ getStatusText(item.status) }}
							</view>
						</view>

						<view class="item-content">
							<view class="info-grid">
								<view class="info-item">
									<text class="info-label">调动人数</text>
									<text class="info-value">
										{{ item.form_data?.items?.length || 0 }}人
									</text>
								</view>
								<view class="info-item">
									<text class="info-label">生效日期</text>
									<text class="info-value">
										{{ item.form_data?.effective_date || '未指定' }}
									</text>
								</view>
								<view class="info-item">
									<text class="info-label">申请人</text>
									<text class="info-value">{{ item.applicant_name || '未知' }}</text>
								</view>
								<view class="info-item">
									<text class="info-label">申请日期</text>
									<text class="info-value">{{ formatDate(item._add_time, 'yyyy-MM-dd') }}</text>
								</view>
							</view>
						</view>

						<view class="item-actions">
							<u-button v-if="canEdit(item)" type="primary" size="medium" :plain="true"
								:custom-style="buttonStyle.plain" @click.stop="handleEdit(item)">
								编辑
							</u-button>
							<u-button v-if="canDelete(item)" type="error" size="medium" :plain="true"
								:custom-style="buttonStyle.dangerPlain" @click.stop="handleDelete(item)">
								删除
							</u-button>
							<u-button type="info" size="medium" :plain="true" :custom-style="buttonStyle.infoPlain"
								@click.stop="showDetail(item)">
								详情
							</u-button>
						</view>
					</view>

					<!-- 空状态 -->
					<view class="empty-wrapper" v-if="!loading && tableData.length === 0">
						<u-empty mode="data" icon="/static/empty.png" text="暂无调动申请记录" color="#949494">
							<u-button type="primary" shape="circle" @click="addBtn" :customStyle="buttonStyle.primary">
								立即新建
							</u-button>
						</u-empty>
					</view>

					<!-- 加载更多 -->
					<view class="load-more" v-if="hasMore && tableData.length > 0">
						<u-loadmore :status="loadMoreStatus" :load-text="loadText" color="#949494" />
					</view>
				</view>
			</scroll-view>
		</view>

		<!-- 动态表单弹窗 -->
		<u-popup v-model="formDialog.show" :mode="popupStyle.mode" :closeable="true"
			:border-radius="popupStyle.border_radius" :height="popupStyle.height" bgColor="#F8F6F1">
			<view class="form-dialog">
				<view class="form-header">
					<text class="form-title">{{ formDialog.title }}</text>
				</view>
				<view class="form-content">
					<view v-if="!formSchema" class="form-loading">
						<u-loading mode="circle" size="36" color="#B89D6A"></u-loading>
						<text class="loading-text">表单加载中...</text>
					</view>
					<view v-else class="dynamic-form-scroll">
						<dynamic-form-dialog :form-schema="formSchema" :form-type-code="formTypeCode"
							:value="formDialog.show" :initial-data="formDialog.data" :butVisible="true"
							:saveLoading="saveFormLoading" :submitLoading="submitFormLoading"
							:simulateLoading="simulateFormLoading" @save="handleFormSave" @submit="handleFormSubmit"
							@simulate="handleSimulate" @preview-file="previewFile" @cancel="closeFormDialog"
							@download-file="downloadFile" />
					</view>
				</view>
			</view>
		</u-popup>

		<!-- 试算结果弹窗 -->
		<u-popup v-model="simulateDialog.show" :mode="popupStyle.mode" :closeable="true"
			:border-radius="popupStyle.border_radius" :height="popupStyle.height" bgColor="#F8F6F1">
			<simulate-handle-dialog :simulate-data="simulateDialog.data" />
		</u-popup>

		<!-- 详情弹窗 -->
		<u-popup v-model="detailDialog.show" :mode="popupStyle.mode" :closeable="true"
			:border-radius="popupStyle.border_radius" :height="popupStyle.height" bgColor="#F8F6F1">
			<view class="detail-dialog">
				<view class="detail-header">
					<text class="detail-title">调动申请详情</text>
				</view>
				<view class="detail-content">
					<view v-if="!formSchema" class="form-loading">
						<u-loading mode="circle" size="36" color="#B89D6A"></u-loading>
						<text class="loading-text">详情加载中...</text>
					</view>
					<view v-else>
						<approve-header-detail :detail-data="detailDialog.data" :form-schema="formSchema"
							:process-info="processInfo" :status-history="statusHistory"
							:current-tasks="detailDialog.currentTasks" :show-basic-info="true" :show-return-info="false"
							:show-approval-flow="true" :show-current-task="true" :show-handle-form="false"
							:form-type-configs="formTypeConfigs" @preview-file="previewFile"
							@download-file="downloadFile" />
					</view>
				</view>
			</view>
		</u-popup>

		<u-modal v-model="deleteDialog.show" :show-cancel-button="true" :show-confirm-button="true" :async-close="true"
			:content="deleteDialog.content" @confirm="confirmDelete" @cancel="cancelDelete" confirmColor="#E74C3C"
			bgColor="#F8F6F1">
		</u-modal>
	</view>
	<file-preview-dialog :value="filePreview.show" :file-data="filePreview.data" @filePreviewClose="filePreviewClose"
		@download-file="downloadFile" />
</template>

<script>
	import DynamicFormDialog from '@/components/dynamic-form-dialog/dynamic-form-dialog.vue';
	import SimulateHandleDialog from '@/components/simulate-handle-dialog/simulate-handle-dialog.vue';
	import FilePreviewDialog from '@/components/file-preview-dialog/file-preview-dialog.vue';
	import ApproveHeaderDetail from '@/components/approve-header-detail/approve-header-detail.vue';

	export default {
		name: 'TransferApply',
		components: {
			DynamicFormDialog,
			SimulateHandleDialog,
			FilePreviewDialog,
			ApproveHeaderDetail,
		},
		data() {
			return {
				popupStyle: {
					mode: 'bottom',
					border_radius: 16,
					height: '90%',
				},
				buttonStyle: {
					primary: {
						height: '64rpx',
						padding: '0 24rpx',
						background: '#2D503E',
						border: 'none'
					},
					plain: {
						padding: '0 24rpx',
						border: '1rpx solid #2D503E',
						color: '#2D503E',
						background: 'transparent',
					},
					dangerPlain: {
						padding: '0 24rpx',
						border: '1rpx solid #E74C3C',
						color: '#E74C3C',
						background: 'transparent',
					},
					infoPlain: {
						padding: '0 24rpx',
						border: '1rpx solid #E4E1D9',
						color: '#555555',
						background: 'transparent',
					},
				},
				loading: true,
				refreshing: false,
				saveFormLoading: false,
				submitFormLoading: false,
				simulateFormLoading: false,

				formSchema: null,
				formTypeCode: 'TRANSFER_APPLY',
				formTypeConfigs: {},

				tableData: [],
				totalCount: 0,
				draftCount: 0,
				pendingCount: 0,

				pagination: {
					pageIndex: 1,
					pageSize: 10,
					total: 0,
				},
				hasMore: true,
				loadMoreStatus: 'loadmore',
				loadText: {
					loadmore: '点击加载更多',
					loading: '正在加载...',
					nomore: '没有更多了',
				},

				statusOptions: [{
						value: '',
						label: '全部状态'
					},
					{
						value: 'draft',
						label: '草稿'
					},
					{
						value: 'pending',
						label: '待处理'
					},
					{
						value: 'rejected',
						label: '已驳回'
					},
					{
						value: 'withdrawn',
						label: '已撤回'
					},
					{
						value: 'approved',
						label: '已通过'
					},
				],

				queryForm1: {
					formData: {
						form_type_code: 'TRANSFER_APPLY',
						status: '',
					},
				},

				formDialog: {
					show: false,
					title: '',
					data: null
				},
				simulateDialog: {
					show: false,
					data: null
				},
				filePreview: {
					show: false,
					data: {
						url: '',
						name: '',
						type: ''
					}
				},
				detailDialog: {
					show: false,
					currentTasks: [],
					data: null
				},
				deleteDialog: {
					show: false,
					content: '确定删除该调动申请吗？',
					data: null
				},
				processInfo: {
					tasks: [],
					instance: null
				},
				statusHistory: [],
			};
		},
		onLoad(options = {}) {
			this.init(options);
		},
		onShow() {
			this.loadListData(true);
		},
		methods: {
			/* ---------- 工具方法 ---------- */
			normalizeSimulateData(rawData) {
				let nodes = rawData.nodes || rawData.data?.nodes || rawData.process?.nodes || rawData.steps || rawData
					.tasks;
				if (!Array.isArray(nodes)) nodes = [];
				const standardNodes = nodes.map(node => ({
					node_key: node.node_key || node.id || `node_${Math.random()}`,
					node_name: node.node_name || node.name || '未命名节点',
					node_type: node.node_type || node.type || 'userTask',
					estimated_assignee: node.estimated_assignee || node.assignee || null,
					assignee_type: node.assignee_type || node.assignType || 'user',
					assignee_value: node.assignee_value || node.assignValue || '',
					duration_estimate: node.duration_estimate || node.duration || 0,
					actions: node.actions || node.availableActions || [],
					conditions: node.conditions || [],
					next_node_keys: node.next_node_keys || node.nextNodes || [],
				}));
				let estimatedDuration = rawData.estimated_duration || rawData.estimatedDuration;
				if (estimatedDuration && typeof estimatedDuration === 'number') {
					estimatedDuration = {
						formatted: `${estimatedDuration} 小时`
					};
				} else if (estimatedDuration && !estimatedDuration.formatted) {
					estimatedDuration = {
						formatted: '未知'
					};
				}
				return {
					nodes: standardNodes,
					process_definition: rawData.process_definition || rawData.processDefinition || null,
					estimated_duration: estimatedDuration,
					total_nodes: standardNodes.length,
					form_type: rawData.form_type || rawData.formType || '未指定',
					...rawData,
				};
			},
			filePreviewClose() {
				this.filePreview.show = false;
			},
			closeFormDialog() {
				this.formDialog.show = false;
			},
			getTransferTypeLabel(value) {
				const map = {
					promotion: '晋升',
					demotion: '降职',
					lateral: '平级调动',
					department_transfer: '部门调动',
					company_transfer: '公司调动',
					position_adjustment: '岗位调整',
				};
				return map[value] || value;
			},
			getStatusText(status) {
				const map = {
					draft: '草稿',
					pending: '待处理',
					rejected: '已驳回',
					withdrawn: '已撤回',
					approved: '已通过',
				};
				return map[status] || status;
			},
			formatDate(timestamp, formatStr) {
				if (!timestamp) return '-';
				return vk.pubfn.timeFormat(timestamp, formatStr || 'yyyy-MM-dd hh:mm:ss');
			},

			/* ---------- 初始化 ---------- */
			async init() {
				try {
					this.loading = true;
					await this.loadFormTypes();
					await this.getFormTypeSchema();
					if (!this.formSchema) this.useDefaultFormSchema();
					await this.loadListData();
				} catch (e) {
					console.error('初始化失败:', e);
					this.useDefaultFormSchema();
				} finally {
					this.loading = false;
				}
			},
			async loadFormTypes() {
				const res = await vk.callFunction({
					url: 'admin/bpmn/form-type/sys/getList',
					data: {
						status: 'active',
						pageIndex: 1,
						pageSize: -1
					},
				});
				if (res.code === 0 && res.rows) {
					const configs = {};
					res.rows.forEach((ft) => (configs[ft.code] = ft));
					this.formTypeConfigs = configs;
				}
			},
			async getFormTypeSchema() {
				const formType = this.formTypeConfigs[this.formTypeCode];
				if (formType?.form_schema) {
					this.formSchema = JSON.parse(formType.form_schema);
				} else {
					const res = await vk.callFunction({
						url: 'admin/bpmn/form-type/sys/getList',
						data: {
							code: this.formTypeCode,
							status: 'active'
						},
					});
					if (res.code === 0 && res.rows && res.rows.length > 0) {
						const ft = res.rows[0];
						this.formSchema = ft.form_schema ? JSON.parse(ft.form_schema) : null;
					}
				}
			},
			useDefaultFormSchema() {
				this.formSchema = {
					fields: [{
							name: "transfer_type",
							label: "调动类型",
							type: "select",
							required: true,
							options: [{
									value: "promotion",
									label: "晋升"
								},
								{
									value: "demotion",
									label: "降职"
								},
								{
									value: "lateral",
									label: "平级调动"
								},
								{
									value: "department_transfer",
									label: "部门调动"
								},
								{
									value: "company_transfer",
									label: "公司调动"
								},
								{
									value: "position_adjustment",
									label: "岗位调整"
								}
							],
							defaultValue: "lateral"
						},
						{
							name: "effective_date",
							label: "生效日期",
							type: "date",
							required: true,
							defaultValue: "",
							day: 3 // 限制选择最近3天
						},
						{
							name: "remarks",
							label: "调动原因",
							type: "textarea",
							required: true,
							placeholder: "请详细说明人员调动的原因和目的",
							rows: 4,
							maxLength: 500,
							defaultValue: ""
						},
						{
							name: "items",
							label: "调动人员",
							type: "array<object>",
							required: true,
							itemFormat: "${employee_name}(${employee_id})从${current_company_name}-${current_department_name}-${current_position_name} --> ${new_company_name}-${new_department_name}-${new_position_name}",
							showAdd: true,
							showClear: true,
							showSort: false,
							defaultValue: {
								employee_id: "",
								employee_name: "",
								current_company_name: "",
								current_department_name: "",
								current_position_name: "",
								new_company_department: [],
								new_company_name: "",
								new_department_name: "",
								new_position_id: "",
								new_position_name: ""
							},
							columns: [{
									key: "employee_id",
									title: "人员",
									type: "table-select",
									required: true,
									action: "admin/hrm/employees/sys/getList",
									placeholder: "选择人员",
									watch: "watchEmployeeChange",
									columns: [{
											key: "employee_id",
											title: "员工工号",
											type: "text",
											idKey: true
										},
										{
											key: "employee_name",
											title: "员工姓名",
											type: "text",
											nameKey: true
										}
									]
								},
								{
									key: "employee_name",
									title: "员工姓名",
									type: "text",
									disabled: true
								},
								{
									key: "current_company_name",
									title: "现公司",
									type: "text",
									disabled: true
								},
								{
									key: "current_department_name",
									title: "现部门",
									type: "text",
									disabled: true
								},
								{
									key: "current_position_name",
									title: "现职务",
									type: "text",
									disabled: true
								},
								{
									key: "new_company_department",
									title: "新公司部门",
									type: "cascader",
									required: true,
									action: "admin/hrm/department/sys/getList",
									placeholder: "请选择新公司和新部门",
									watch: "handleCascaderChange"
								},
								{
									key: "new_company_name",
									title: "新公司",
									type: "text",
									disabled: true
								},
								{
									key: "new_department_name",
									title: "新部门",
									type: "text",
									disabled: true
								},
								{
									key: "new_position_id",
									title: "新职务",
									type: "remote-select",
									required: true,
									action: "admin/hrm/position/sys/getList",
									placeholder: "请选择职位名称",
									watch: "watchNewPositionChange"
								},
								{
									key: "new_position_name",
									title: "新职务名称",
									type: "text",
									disabled: true
								}
							]
						},
						{
							name: "work_handover",
							label: "工作交接要求",
							type: "textarea",
							required: false,
							placeholder: "请说明工作交接的具体要求和时间安排",
							rows: 4,
							maxLength: 500,
							defaultValue: ""
						},
						{
							name: "file_attachments",
							label: "相关附件",
							type: "file",
							required: false,
							multiple: true,
							accept: ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.png",
							maxSize: 10,
							maxCount: 10,
							description: "支持上传调动依据、任命文件、评估报告等相关文档"
						}
					],
					layout: {
						type: "grid",
						columns: 2,
						groups: [{
								title: "调动基本信息",
								fields: ["transfer_type", "effective_date"]
							},
							{
								title: "调动人员详情",
								fields: ["items"],
								fullWidth: true
							},
							{
								title: "调动说明",
								fields: ["remarks"],
								fullWidth: true
							},
							{
								title: "后续安排",
								fields: ["work_handover"],
								fullWidth: true
							},
							{
								title: "附件材料",
								fields: ["file_attachments"],
								fullWidth: true
							}
						]
					}
				};
			},

			/* ---------- 数据加载 ---------- */
			async loadListData(reset = true) {
				if (reset) {
					this.pagination.pageIndex = 1;
					this.hasMore = true;
					this.loadMoreStatus = 'loadmore';
				}
				const params = {
					pageIndex: this.pagination.pageIndex,
					pageSize: this.pagination.pageSize,
					...this.queryForm1.formData,
				};
				const res = await vk.callFunction({
					url: 'client/bpmn/application-form/sys/getList',
					data: params,
				});
				if (res.code === 0) {
					const data = res.rows || [];
					if (reset) {
						this.tableData = data;
					} else {
						this.tableData = [...this.tableData, ...data];
					}
					this.pagination.total = res.total || 0;
					this.countStats();
					this.hasMore = data.length >= this.pagination.pageSize;
					this.loadMoreStatus = this.hasMore ? 'loadmore' : 'nomore';
				}
				this.loading = false;
				this.refreshing = false;
				uni.stopPullDownRefresh();
			},
			countStats() {
				this.totalCount = this.tableData.length;
				this.draftCount = this.tableData.filter((i) => i.status === 'draft').length;
				this.pendingCount = this.tableData.filter((i) => i.status === 'pending').length;
			},
			onPullDownRefresh() {
				this.refreshing = true;
				this.loadListData(true);
			},
			loadMore() {
				if (!this.hasMore || this.loadMoreStatus === 'loading' || this.loading) return;
				this.loadMoreStatus = 'loading';
				this.pagination.pageIndex++;
				this.loadListData(false);
			},

			/* ---------- 筛选 ---------- */
			getStatusTitle() {
				const v = this.queryForm1.formData.status;
				if (!v) return '全部状态';
				return this.statusOptions.find((o) => o.value === v)?.label || '状态';
			},
			handleStatusChange(status) {
				this.queryForm1.formData.status = status;
				this.loadListData(true);
			},

			/* ---------- 权限判断 ---------- */
			canEdit(item) {
				const uid = vk.getVuex('$user.userInfo')?.username;
				return item.status === 'draft' && item.applicant_id === uid;
			},
			canDelete(item) {
				return this.canEdit(item);
			},

			/* ---------- 操作 ---------- */
			addBtn() {
				if (!this.formSchema) {
					uni.showToast({
						title: '表单配置加载中',
						icon: 'none'
					});
					return;
				}
				this.formDialog = {
					show: true,
					title: '新建人事调动申请',
					data: {
						form_type_code: this.formTypeCode,
						form_data: {}
					},
				};
			},
			handleEdit(item) {
				const formData = {
					...item
				};
				if (item.form_data) {
					Object.keys(item.form_data).forEach((k) => (formData[k] = item.form_data[k]));
				}
				this.formDialog = {
					show: true,
					title: '编辑人事调动申请',
					data: formData
				};
			},
			handleDelete(item) {
				this.deleteDialog.data = item;
				this.deleteDialog.show = true;
			},
			async confirmDelete() {
				const item = this.deleteDialog.data;
				const res = await vk.callFunction({
					url: 'admin/bpmn/application-form/sys/delete',
					data: {
						id: item._id
					},
				});
				// 删除附件
				item.form_data?.file_attachments.map(async (e, index) => {
					await vk.myfn.deleteFile(e);
				});
				if (res.code === 0) {
					uni.showToast({
						title: '删除成功',
						icon: 'success'
					});
					this.loadListData(true);
				} else {
					uni.showToast({
						title: res.msg || '删除失败',
						icon: 'none'
					});
				}
				this.deleteDialog.show = false;
			},
			cancelDelete() {
				this.deleteDialog.show = false;
			},

			/* ---------- 表单保存/提交/试算 ---------- */
			async handleFormSave(formData) {
				formData._id = formData._id ? formData._id : this.formDialog.data._id;
				this.saveFormLoading = true;
				try {
					let url = "admin/bpmn/application-form/sys/add";
					if (formData._id) {
						url = "admin/bpmn/application-form/sys/update";
					}

					const res = await vk.callFunction({
						url,
						data: {
							...formData,
							_id: formData._id
						}
					});

					if (res.code === 0) {
						uni.showToast({
							title: '保存成功',
							icon: 'success'
						});
						this.formDialog.show = false;
						this.loadListData(true);
					} else {
						uni.showToast({
							title: res.msg || '保存失败',
							icon: 'none'
						});
					}
				} catch (error) {
					console.error('保存失败:', error);
					uni.showToast({
						title: '保存失败',
						icon: 'none'
					});
				} finally {
					this.saveFormLoading = false;
				}
			},
			async handleFormSubmit(formData) {
				formData._id = formData._id ? formData._id : this.formDialog.data._id;
				this.submitFormLoading = true;
				try {
					const userInfo = vk.getVuex('$user.userInfo');
					const employeeCount = formData.form_data?.items?.length || 0;
					const calculatedValues = {
						employee_count: employeeCount,
						transfer_type: formData.form_data?.transfer_type,
					};
					const title =
						`${userInfo?.username || '用户'}的人事调动申请 - ${this.getTransferTypeLabel(formData.form_data?.transfer_type)}`;
					const submitData = {
						...formData,
						calculated_values: calculatedValues,
						userInfo,
						title,
					};
					if (formData._id) {
						submitData._id = formData._id;
						submitData.status = 'pending';
					}
					const res = await vk.callFunction({
						url: 'admin/bpmn/application-form/pub/submit',
						data: submitData,
					});
					if (res.code === 0) {
						uni.showToast({
							title: '提交成功',
							icon: 'success'
						});
						this.formDialog.show = false;
						this.loadListData(true);
					} else {
						uni.showToast({
							title: res.msg || '提交失败',
							icon: 'none'
						});
					}
				} catch (e) {
					console.error('提交失败:', e);
					uni.showToast({
						title: '提交失败',
						icon: 'none'
					});
				} finally {
					this.submitFormLoading = false;
				}
			},
			async handleSimulate(formData) {
				this.simulateFormLoading = true;
				try {
					const userInfo = vk.getVuex('$user.userInfo');
					const employeeCount = formData.form_data?.items?.length || 0;
					const calculatedValues = {
						employee_count: employeeCount,
						transfer_type: formData.form_data?.transfer_type,
					};
					const simulateData = {
						form_type_code: this.formTypeCode,
						form_data: formData.form_data,
						calculated_values: calculatedValues,
						process_definition_key: 'TRANSFER_APPLY', // 可以根据需要动态获取
						userInfo,
					};
					const res = await vk.callFunction({
						url: 'admin/bpmn/process-engine/pub/simulate',
						data: simulateData,
					});
					if (res.code === 0) {
						const result = this.normalizeSimulateData(res.data);
						this.showSimulateResult(result);
					} else {
						uni.showToast({
							title: res.msg || '试算失败',
							icon: 'none'
						});
					}
				} catch (e) {
					console.error('试算失败:', e);
					uni.showToast({
						title: '试算失败',
						icon: 'none'
					});
				} finally {
					this.simulateFormLoading = false;
				}
			},
			showSimulateResult(result) {
				this.simulateDialog.data = result;
				this.simulateDialog.show = true;
			},
			submitAfterSimulate() {
				this.simulateDialog.show = false;
				this.handleFormSubmit(this.formDialog.data);
			},

			/* ---------- 详情 ---------- */
			async showDetail(item) {
				this.detailDialog.data = item;
				await this.loadProcessFlow(item);
				await this.loadStatusHistory(item);
				this.detailDialog.show = true;
			},
			async loadProcessFlow(item) {
				try {
					const userInfo = vk.getVuex('$user.userInfo');
					const taskRes = await vk.callFunction({
						url: 'admin/bpmn/task/pub/getProcessFlow',
						data: {
							formData: {
								application_id: item._id
							},
							userInfo,
							orderBy: 'sequence asc',
						},
					});
					if (taskRes.code === 0) {
						this.processInfo.tasks = taskRes.rows || [];
					}
					if (item.process_instance_id) {
						const instanceRes = await vk.callFunction({
							url: 'admin/bpmn/instance/sys/getList',
							data: {
								formData: {
									_id: item.process_instance_id
								}
							},
						});
						if (instanceRes.code === 0 && instanceRes.rows?.length > 0) {
							this.processInfo.instance = instanceRes.rows[0];
						}
					}
				} catch (e) {
					console.error('加载审批流程失败:', e);
				}
			},
			async loadStatusHistory(item) {
				try {
					this.statusHistory = [{
						action: 'create',
						operation_time: item._add_time,
						operator_name: item.applicant_name,
						comment: '创建人事调动申请',
						task_name: '申请创建',
					}, ];
					const historyRes = await vk.callFunction({
						url: 'admin/bpmn/task-history/sys/getList',
						data: {
							formData: {
								application_id: item._id,
								action: 'create'
							},
							orderBy: 'operation_time asc',
						},
					});
					if (historyRes.code === 0 && historyRes.rows) {
						historyRes.rows.forEach((history) => {
							this.statusHistory.push({
								action: history.action,
								operation_time: history.operation_time,
								operator_name: history.operator_name,
								comment: history.comment,
								task_name: this.getTaskNameFromHistory(history),
							});
						});
					}
					this.statusHistory.sort((a, b) => a.operation_time - b.operation_time);
				} catch (e) {
					console.error('加载状态历史失败:', e);
				}
			},
			getTaskNameFromHistory(history) {
				if (history.task_data?.node_info) return history.task_data.node_info.node_name;
				if (history.task_snapshot) return history.task_snapshot.task_name;
				return '任务处理';
			},

			/* ---------- 文件 ---------- */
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
					name: file.name || '未命名文件',
					type: this.getFileType(file),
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
								fail: (err) => uni.showToast({
									title: '保存失败',
									icon: 'none'
								}),
							});
						} else {
							uni.showToast({
								title: '下载失败',
								icon: 'none'
							});
						}
					},
					fail: () => uni.showToast({
						title: '下载失败',
						icon: 'none'
					}),
				});
			},
			getFileType(file) {
				if (!file) return 'unknown';
				const name = file.name || '';
				const type = file.type || '';
				if (type.includes('pdf') || /\.pdf$/i.test(name)) return 'pdf';
				if (type.includes('image') || /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(name)) return 'image';
				if (type.includes('text') || /\.(txt|md)$/i.test(name)) return 'text';
				return 'other';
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

	.container {
		min-height: 100vh;
		background-color: var(--color-bg);
		background-image:
			radial-gradient(circle at 12% 10%, rgba(45, 80, 62, 0.04) 0, transparent 30%),
			radial-gradient(circle at 86% 20%, rgba(184, 157, 106, 0.05) 0, transparent 26%);
		padding-bottom: 20rpx;
	}

	/* 筛选区域 */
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

				/* 深度穿透 u-dropdown 样式 */
				::v-deep .u-dropdown__menu {
					height: 72rpx;
					background: var(--color-card) !important;
					border-radius: 36rpx;
					border: 1rpx solid var(--color-gold);
					padding: 0 24rpx;

					.u-dropdown__menu__item {
						font-size: 28rpx;
						color: var(--color-primary) !important;
						font-weight: 500;
					}

					.u-icon {
						color: var(--color-primary) !important;
					}
				}
			}
		}
	}

	/* 统计卡片 */
	.stats-cards {
		display: flex;
		padding: 0 var(--gap-lg) var(--gap-lg);
		gap: var(--gap-md);

		.stat-card {
			flex: 1;
			background: var(--color-card);
			border-radius: var(--radius-md);
			padding: 24rpx 16rpx;
			box-shadow: var(--shadow-card);
			display: flex;
			flex-direction: column;
			align-items: center;
			border: 1rpx solid var(--color-line);
			transition: all 0.22s ease;

			&:active {
				background: #FFFEFB;
				transform: translateY(2rpx);
				box-shadow: var(--shadow-hover);
			}

			.stat-number {
				font-size: 44rpx;
				font-weight: 700;
				line-height: 1.2;
				margin-bottom: 8rpx;
			}

			.stat-label {
				font-size: 24rpx;
				color: var(--color-body);
			}

			&.total .stat-number {
				color: var(--color-primary);
			}

			&.draft .stat-number {
				color: var(--color-gold);
			}

			&.pending .stat-number {
				color: #e67e22;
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

	/* 列表区域 */
	.list-section {
		.list-scroll {
			height: calc(100vh - 340rpx);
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
				transition: all 0.22s ease;
				position: relative;
				overflow: hidden;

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
					justify-content: space-between;
					align-items: center;
					margin-bottom: var(--gap-md);

					.title-wrapper {
						display: flex;
						align-items: center;
						flex: 1;

						.item-title {
							font-size: 32rpx;
							font-weight: 600;
							color: var(--color-title);
							margin-left: 12rpx;
							overflow: hidden;
							text-overflow: ellipsis;
							white-space: nowrap;
						}
					}

					.status-tag {
						font-size: 22rpx;
						padding: 6rpx 18rpx;
						border-radius: 30rpx;
						font-weight: 500;
						border: 1rpx solid;
						flex-shrink: 0;
						
						/* 状态颜色自定义 */
						&.tag-draft {
							background: var(--color-gold-light);
							color: var(--color-gold);
							border-color: var(--color-gold);
						}
						&.tag-pending {
							background: #FFF4E6;
							color: #e67e22;
							border-color: #e67e22;
						}
						&.tag-approved {
							background: var(--color-primary-light);
							color: var(--color-primary);
							border-color: var(--color-primary);
						}
						&.tag-rejected, &.tag-withdrawn {
							background: #FFF1F1;
							color: #E74C3C;
							border-color: #E74C3C;
						}
					}
				}

				.item-content {
					.info-grid {
						display: flex;
						flex-wrap: wrap;
						margin-bottom: 16rpx;

						.info-item {
							width: 50%;
							margin-bottom: 16rpx;
							display: flex;
							align-items: baseline;

							.info-label {
								font-size: 26rpx;
								color: var(--color-placeholder);
								width: 120rpx;
							}

							.info-value {
								font-size: 28rpx;
								color: var(--color-title);
								font-weight: 500;
								flex: 1;
								overflow: hidden;
								text-overflow: ellipsis;
								white-space: nowrap;
							}
						}
					}

					.item-footer {
						display: flex;
						justify-content: flex-end;

						.time-info {
							display: flex;
							align-items: center;
							font-size: 24rpx;
							color: var(--color-placeholder);

							text {
								margin-left: 6rpx;
							}
						}
					}
				}

				.item-actions {
					display: flex;
					justify-content: flex-end;
					margin-top: var(--gap-lg);
					padding-top: var(--gap-md);
					border-top: 1rpx solid var(--color-line);
					gap: var(--gap-md);
				}
			}

			.empty-wrapper {
				padding: 100rpx 0;
			}
		}
	}

	/* 弹窗样式 */
	.form-dialog,
	.detail-dialog {
		background-color: var(--color-bg); /* 全局底色 */
		border-radius: var(--radius-lg) var(--radius-lg) 0 0;
		height: 100%;
		display: flex;
		flex-direction: column;

		.form-header,
		.detail-header {
			padding: var(--gap-xl) var(--gap-lg) var(--gap-md);
			text-align: center;
			border-bottom: 1rpx solid var(--color-line);
			flex-shrink: 0; /* 防止头部被挤压 */

			.form-title,
			.detail-title {
				font-size: 36rpx;
				font-weight: 600;
				color: var(--color-title);
				letter-spacing: 1rpx;
			}
		}

		.form-content,
		.detail-content {
			flex: 1;
			height: 0; /* 配合 flex 实现内部滚动 */
			background-color: var(--color-bg); /* 确保内容区底色 */
			
			/* 让包含动态表单的容器填满并滚动 */
			.dynamic-form-scroll {
				height: 100%;
				overflow-y: auto;
				background-color: var(--color-bg);
			}

			/* 重绘表单内部标题 */
			::v-deep .vk-data-form .bar-title {
				font-size: 28rpx !important;
				font-weight: 600 !important;
				color: var(--color-primary) !important;
				background-color: var(--color-primary-light) !important;
				padding: 16rpx 20rpx !important;
				border-radius: var(--radius-sm) !important;
				margin: 24rpx 0 16rpx !important;
				border-left: 4rpx solid var(--color-gold) !important;
			}

			::v-deep .el-form-item__label,
			::v-deep .u-form-item__body__left__content__label {
				font-size: 28rpx !important;
				font-weight: 600 !important;
				color: var(--color-title) !important;
			}

			::v-deep .el-form-item,
			::v-deep .u-form-item {
				margin-bottom: 24rpx !important;
				padding: 0 4rpx;
			}

			::v-deep .el-input,
			::v-deep .u-input {
				width: 100% !important;
			}

			.form-loading {
				display: flex;
				flex-direction: column;
				align-items: center;
				padding: 60rpx 0;

				.loading-text {
					margin-top: 20rpx;
					color: var(--color-placeholder);
				}
			}
		}
	}
</style>