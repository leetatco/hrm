<template>
	<view class="page-body">
		<!-- 搜索区域 -->
		<vk-data-table-query ref="queryForm1" v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search" @reset="resetForm">
			<template v-slot:overtime_date>
				<vk-data-input-date-time v-model="queryForm1.formData.overtime_date"
					type="daterange"></vk-data-input-date-time>
			</template>
		</vk-data-table-query>

		<!-- 操作按钮 -->
		<view class="btn-group">
			<el-row>
				<el-button type="primary" size="small" icon="el-icon-download"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-export')"
					@click="exportExcel">导出全部</el-button>
			</el-row>
		</view>

		<!-- 表格区域 -->
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:custom-right-btns="table1.customRightBtns" :selection="false" :row-no="false" :pagination="true">
		</vk-data-table>

		<!-- 详情弹窗 -->
		<vk-data-dialog v-model="detailDialog.show" :title="detailDialog.title" width="700px" top="5vh"
			:close-on-click-modal="false">
			<view v-if="detailDialog.loading" style="text-align:center;padding:50px;">
				<i class="el-icon-loading" style="font-size:30px;"></i>
				<p>加载中...</p>
			</view>
			<view v-else-if="detailDialog.data" style="max-height:70vh;overflow-y:auto;">
				<el-card shadow="never" class="detail-card">
					<div slot="header"><span>基本信息</span></div>
					<el-descriptions :column="2" border>
						<el-descriptions-item label="员工工号">{{ detailDialog.data.employee_id }}</el-descriptions-item>
						<el-descriptions-item
							label="员工姓名">{{ detailDialog.data.employee_name || '-' }}</el-descriptions-item>
						<el-descriptions-item
							label="加班日期">{{ vk.pubfn.timeFormat(new Date(detailDialog.data.overtime_date), 'yyyy-MM-dd') }}</el-descriptions-item>
						<el-descriptions-item label="加班类型">
							<el-tag :type="detailDialog.data.overtime_type === 'paid' ? 'warning' : 'success'">
								{{ detailDialog.data.overtime_type === 'paid' ? '计薪' : '调休' }}
							</el-tag>
						</el-descriptions-item>
						<el-descriptions-item
							label="申请加班时长">{{ vk.myfn.formatMinutes(detailDialog.data.apply_total_minutes) }}</el-descriptions-item>
						<el-descriptions-item
							label="实际加班时长">{{ vk.myfn.formatMinutes(detailDialog.data.total_minutes) }}</el-descriptions-item>
						<el-descriptions-item label="汇入状态">
							<el-tag :type="getImportStatusType(detailDialog.data.import_status)">
								{{ getImportStatusText(detailDialog.data.import_status) }}
							</el-tag>
						</el-descriptions-item>
						<el-descriptions-item label="迟到分钟数">
							<span :style="{color: detailDialog.data.late_minutes > 0 ? '#F56C6C' : ''}">
								{{ detailDialog.data.late_minutes ? detailDialog.data.late_minutes : '无' }}
							</span>
						</el-descriptions-item>
						<el-descriptions-item label="早退分钟数">
							<span :style="{color: detailDialog.data.early_minutes > 0 ? '#E6A23C' : ''}">
								{{ detailDialog.data.early_minutes ? detailDialog.data.early_minutes : '无' }}
							</span>
						</el-descriptions-item>

						<el-descriptions-item
							label="汇入时间">{{ formatDate(detailDialog.data.update_date) }}</el-descriptions-item>
						<el-descriptions-item
							label="汇入信息">{{ detailDialog.data.import_msg || '-' }}</el-descriptions-item>
					</el-descriptions>
				</el-card>

				<el-card shadow="never" class="detail-card" style="margin-top:15px;">
					<div slot="header"><span>时段明细</span></div>
					<view v-if="detailDialog.data.morning_range || detailDialog.data.afternoon_range">
						<el-descriptions :column="1" border>
							<el-descriptions-item label="上午时段"
								v-if="detailDialog.data.morning_range && Array.isArray(detailDialog.data.morning_range)">
								{{ detailDialog.data.morning_range[0] }} ~ {{ detailDialog.data.morning_range[1] }}
							</el-descriptions-item>
							<el-descriptions-item label="下午时段"
								v-if="detailDialog.data.afternoon_range && Array.isArray(detailDialog.data.afternoon_range)">
								{{ detailDialog.data.afternoon_range[0] }} ~ {{ detailDialog.data.afternoon_range[1] }}
							</el-descriptions-item>
						</el-descriptions>
					</view>
					<view v-else>
						<el-empty description="无时段信息"></el-empty>
					</view>
				</el-card>
			</view>
			<template v-slot:footer>
				<el-button @click="detailDialog.show = false">关闭</el-button>
			</template>
		</vk-data-dialog>
	</view>
</template>

<script>
	let vk = uni.vk;
	let originalForms = {};
	const colWidth = 200;

	export default {
		data() {
			return {
				table1: {
					action: "admin/hrm/attendance/sys/overtimerecord/getList",
					customRightBtns: [{
						mode: 'custom',
						title: '详情',
						icon: 'el-icon-view',
						type: 'primary',
						show: () => this.$hasRole('admin') || this.$hasPermission(
							'hrm-attendance-view'),
						onClick: (item) => {
							this.onDetail(item);
						}
					}],
					columns: [{
							key: "employee_id",
							title: "员工工号",
							type: "text",
							width: colWidth - 40
						},
						{
							key: "employee_name",
							title: "员工姓名",
							type: "text",
							width: colWidth - 40,
							formatter: (val, row) => row.employees ? row.employees.employee_name : ''
						},
						{
							key: "overtime_date",
							title: "加班日期",
							type: "date",
							dateType: "date",
							valueFormat: "yyyy-MM-dd",
							width: colWidth - 60
						},
						{
							key: "apply_total_minutes",
							title: "申请实际加班时长",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "total_minutes",
							title: "实际实际加班时长",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "late_minutes",
							title: "迟到(分)",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => val || 0
						},
						{
							key: "early_minutes",
							title: "早退(分)",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => val || 0
						},
						{
							key: "overtime_type",
							title: "类型",
							type: "tag",
							width: colWidth - 80,
							data: [{
									value: "paid",
									label: "计薪",
									tagType: "warning"
								},
								{
									value: "compensatory",
									label: "调休",
									tagType: "success"
								}
							]
						},
						{
							key: "import_status",
							title: "状态",
							type: "tag",
							width: colWidth - 80,
							data: [{
									value: 0,
									label: "未汇入",
									tagType: "info"
								},
								{
									value: 1,
									label: "已汇入",
									tagType: "success"
								},
								{
									value: 2,
									label: "失败",
									tagType: "danger"
								}
							]
						},
						{
							key: "update_date",
							title: "汇入时间",
							type: "date",
							dateType: "date",
							valueFormat: "yyyy-MM-dd hh:mm",
							width: colWidth - 60
						}
					]
				},
				queryForm1: {
					formData: {},
					columns: [{
							key: "employee_id",
							title: "员工",
							type: "table-select",
							placeholder: "请选择员工",
							width: colWidth + 40,
							action: "admin/hrm/employees/sys/getList",
							multiple: false,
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
							],
							queryColumns: [{
									key: "employee_id",
									title: "员工工号",
									type: "text",
									width: 150,
									mode: "%%"
								},
								{
									key: "employee_name",
									title: "员工姓名",
									type: "text",
									width: 150,
									mode: "%%"
								}
							],
							mode: "="
						},
						{
							key: "company_id",
							title: "公司名称",
							type: "remote-select",
							placeholder: "请选择公司名称",
							action: "admin/hrm/company/sys/getList",
							width: colWidth,
							props: {
								list: "rows",
								value: "company_id",
								label: "company_name"
							},
							showAll: true,
							actionData: {
								pageSize: 1000
							},
							mode: "="
						},
						{
							key: "overtime_date",
							title: "加班日期",
							type: "datetimerange",
							width: colWidth + 120,
							mode: "[]"
						},
						{
							key: "overtime_type",
							title: "加班类型",
							type: "select",
							width: colWidth - 60,
							data: [{
									value: "paid",
									label: "计薪"
								},
								{
									value: "compensatory",
									label: "调休"
								}
							],
							mode: "="
						},
						{
							key: "import_status",
							title: "状态",
							type: "select",
							width: colWidth - 80,
							data: [{
									value: 0,
									label: "未汇入"
								},
								{
									value: 1,
									label: "已汇入"
								},
								{
									value: 2,
									label: "失败"
								}
							],
							mode: "="
						}
					]
				},
				detailDialog: {
					show: false,
					title: '',
					data: null,
					loading: false
				}
			};
		},
		methods: {
			init(options) {
				originalForms["form1"] = vk.pubfn.copyObject(this.form1);
			},
			pageTo(path) {
				vk.navigateTo(path);
			},
			resetForm() {
				vk.pubfn.resetForm(originalForms, this);
			},
			search() {
				this.$refs.table1.search();
			},
			refresh() {
				this.$refs.table1.refresh();
			},
			async exportExcel() {
				this.$refs.table1.exportExcel({
					fileName: '加班汇入记录',
					title: "正在导出数据...",
					columns: [{
							key: "employee_id",
							title: "员工工号",
							type: "text"
						},
						{
							key: "employee_name",
							title: "员工姓名",
							type: "text",
							formatter: (val, row) => row.employees ? row.employees.employee_name : ''
						},
						{
							key: "overtime_date",
							title: "加班日期",
							type: "date",
							dateType: "date",
							valueFormat: "yyyy-MM-dd"
						},
						{
							key: "total_minutes",
							title: "实际加班时长",
							type: "text",
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "late_minutes",
							title: "迟到(分)",
							type: "text",
							formatter: (val) => val || 0
						},
						{
							key: "early_minutes",
							title: "早退(分)",
							type: "text",
							formatter: (val) => val || 0
						},
						{
							key: "overtime_type",
							title: "类型",
							type: "text",
							formatter: (val) => val === 'paid' ? '计薪' : '调休'
						},
						{
							key: "import_status",
							title: "状态",
							type: "text",
							formatter: (val) => this.getImportStatusText(val)
						},
						{
							key: "update_date",
							title: "汇入时间",
							type: "time"
						}
					],
					pageIndex: 1,
					pageSize: -1
				});
			},

			onDetail(item) {
				this.detailDialog.show = true;
				this.detailDialog.loading = true;
				this.detailDialog.data = {
					...item,
					employee_name: item.employees ? item.employees.employee_name : ''
				};
				this.detailDialog.title = '加班汇入详情';
				this.detailDialog.loading = false;
			},

			getImportStatusType(status) {
				const map = {
					0: 'info',
					1: 'success',
					2: 'danger'
				};
				return map[status] || 'info';
			},
			getImportStatusText(status) {
				const map = {
					0: '未汇入',
					1: '已汇入',
					2: '失败'
				};
				return map[status] || status;
			},
			formatDate(timestamp) {
				return timestamp ? vk.pubfn.timeFormat(timestamp, 'yyyy-MM-dd hh:mm:ss') : '-';
			}
		}
	};
</script>

<style lang="scss" scoped>
	.page-body {
		padding: 20rpx;
	}

	.btn-group {
		margin: 20rpx 0;
	}

	.detail-card {
		margin-bottom: 15px;
	}
</style>