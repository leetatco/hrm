<template>
	<view class="page-body">
		<!-- 搜索区域 -->
		<vk-data-table-query ref="queryForm1" v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search" @reset="resetForm">
		</vk-data-table-query>

		<!-- 操作按钮 -->
		<view class="btn-group">
			<el-row>
				<el-button type="success" size="small" icon="el-icon-refresh"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-add')"
					@click="showGenerateDialog">生成月度汇总</el-button>

				<!-- 批量转为计薪 -->
				<el-button type="warning" size="small" icon="el-icon-s-operation"
					v-if="($hasRole('admin') || $hasPermission('hrm-attendance-add')) && table1.multipleSelection.length > 0"
					@click="batchTransferToPaid">
					批量转为计薪 ({{ table1.multipleSelection.length }})
				</el-button>

				<el-button type="primary" size="small" icon="el-icon-download"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-export')"
					@click="exportExcelAll">导出全部</el-button>
			</el-row>
		</view>

		<!-- 表格区域 -->
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:custom-right-btns="table1.customRightBtns" :selection="true" :row-no="false" :pagination="true"
			@update="updateBtn" @delete="deleteBtn" @current-change="currentChange" @selection-change="selectionChange"
			:page-sizes="pageSizes" right-btns-align="right"></vk-data-table>

		<!-- 生成弹窗 -->
		<vk-data-dialog v-model="generateDialog.show" title="生成月度汇总" width="500px" top="10vh"
			:close-on-click-modal="false">
			<el-form :model="generateForm" :rules="generateRules" ref="generateFormRef" label-width="100px">
				<el-form-item label="考勤月份" prop="attendance_ym" required>
					<el-date-picker v-model="generateForm.attendance_ym" type="month" value-format="yyyy-MM"
						placeholder="选择月份" style="width: 100%"></el-date-picker>
				</el-form-item>
				<el-form-item label="员工" prop="employee_ids">
					<vk-data-input-table-select v-model="generateForm.employee_ids" multiple
						action="admin/hrm/employees/sys/getList" placeholder="全部员工（留空则汇总所有）" :columns="[
              { key: 'employee_id', title: '员工工号', type: 'text', idKey: true },
              { key: 'employee_name', title: '员工姓名', type: 'text', nameKey: true }
            ]" :queryColumns="[
              { key: 'employee_id', title: '员工工号', type: 'text', width: 150, mode: '%%' },
              { key: 'employee_name', title: '员工姓名', type: 'text', width: 150, mode: '%%' }
            ]"></vk-data-input-table-select>
				</el-form-item>
			</el-form>
			<template v-slot:footer>
				<el-button @click="generateDialog.show = false">取消</el-button>
				<el-button type="primary" @click="doGenerate" :loading="generateLoading">开始生成</el-button>
			</template>
		</vk-data-dialog>

		<!-- 编辑弹窗 -->
		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="950px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form ref="form1" v-model="form1.data" :rules="form1.props.rules" :action="form1.props.action"
				:form-type="form1.props.formType" :columns="form1.props.columns" label-width="130px" :inline="true"
				:columnsNumber="2" @success="form1Success" :border="true"></vk-data-form>
		</vk-data-dialog>

		<!-- 详情弹窗 -->
		<vk-data-dialog v-model="detailDialog.show" :title="detailDialog.title" width="800px" top="5vh"
			:close-on-click-modal="false">
			<view v-if="detailDialog.data" style="max-height:70vh;overflow-y:auto;">
				<el-card shadow="never" class="detail-card">
					<div slot="header"><span>员工信息</span></div>
					<el-descriptions :column="2" border>
						<el-descriptions-item label="员工工号">{{ detailDialog.data.employee_id }}</el-descriptions-item>
						<el-descriptions-item
							label="员工姓名">{{ detailDialog.data.employee_name || '-' }}</el-descriptions-item>
						<el-descriptions-item label="身份证号">{{ detailDialog.data.card || '-' }}</el-descriptions-item>
						<el-descriptions-item label="统计周期">{{ detailDialog.data.period_start }} ~
							{{ detailDialog.data.period_end }}</el-descriptions-item>
						<el-descriptions-item label="考勤月份">{{ detailDialog.data.attendance_ym }}</el-descriptions-item>
						<el-descriptions-item label="计薪方式">
							<el-tag :type="getSalaryTypeTag(detailDialog.data.salary_type)">
								{{ getSalaryTypeText(detailDialog.data.salary_type) }}
							</el-tag>
						</el-descriptions-item>
					</el-descriptions>
				</el-card>

				<el-card shadow="never" class="detail-card" style="margin-top:15px;">
					<div slot="header"><span>汇总信息</span></div>
					<el-descriptions :column="2" border>
						<el-descriptions-item label="应出勤天数">{{ detailDialog.data.should_days }}</el-descriptions-item>
						<el-descriptions-item label="实际出勤天数">{{ detailDialog.data.actual_days }}</el-descriptions-item>
						<el-descriptions-item label="休息天数">{{ detailDialog.data.rest_days }}</el-descriptions-item>
						<el-descriptions-item label="应出勤时长">
							{{ vk.myfn.formatMinutes(detailDialog.data.should_minutes) }}
						</el-descriptions-item>
						<el-descriptions-item label="实际出勤时长">
							{{ vk.myfn.formatMinutes(detailDialog.data.actual_minutes) }}
						</el-descriptions-item>
						<el-descriptions-item v-if="detailDialog.data.salary_type === 2" label="计薪天数">
							{{ detailDialog.data.pay_days }}
						</el-descriptions-item>
						<el-descriptions-item v-if="detailDialog.data.salary_type === 3" label="计薪小时数">
							{{ detailDialog.data.pay_hours }}
						</el-descriptions-item>
						<el-descriptions-item label="迟到">{{ detailDialog.data.late_count }}次 /
							{{ vk.myfn.formatMinutes(detailDialog.data.late_minutes) }}</el-descriptions-item>
						<el-descriptions-item label="早退">{{ detailDialog.data.early_count }}次 /
							{{ vk.myfn.formatMinutes(detailDialog.data.early_minutes) }}</el-descriptions-item>
						<el-descriptions-item label="旷工">{{ detailDialog.data.absent_count }}次 /
							{{ vk.myfn.formatMinutes(detailDialog.data.absent_minutes) }}</el-descriptions-item>
						<el-descriptions-item
							label="加班合计">{{ vk.myfn.formatMinutes(detailDialog.data.overtime_minutes) }}</el-descriptions-item>
						<el-descriptions-item label="调休加班">
							{{ vk.myfn.formatMinutes(detailDialog.data.overtime_compensatory_minutes) }}
						</el-descriptions-item>
						<el-descriptions-item label="计薪加班">
							{{ vk.myfn.formatMinutes(detailDialog.data.overtime_paid_minutes) }}
						</el-descriptions-item>
						<el-descriptions-item
							label="请假">{{ vk.myfn.formatMinutes(detailDialog.data.leave_minutes) }}</el-descriptions-item>
						<el-descriptions-item
							label="出差">{{ vk.myfn.formatMinutes(detailDialog.data.trip_minutes) }}</el-descriptions-item>
						<el-descriptions-item
							label="外出">{{ vk.myfn.formatMinutes(detailDialog.data.outing_minutes) }}</el-descriptions-item>
						<el-descriptions-item
							label="调休">{{ vk.myfn.formatMinutes(detailDialog.data.compensatory_minutes) }}</el-descriptions-item>
						<el-descriptions-item label="补卡次数">{{ detailDialog.data.remedy_count }}</el-descriptions-item>
						<el-descriptions-item label="是否豁免">
							<el-tag :type="detailDialog.data.exempted ? 'info' : 'success'">
								{{ detailDialog.data.exempted ? '豁免' : '正常' }}
							</el-tag>
						</el-descriptions-item>
						<el-descriptions-item label="全勤">
							<el-tag :type="detailDialog.data.full_attendance ? 'success' : 'info'">
								{{ detailDialog.data.full_attendance ? '是' : '否' }}
							</el-tag>
						</el-descriptions-item>
						<el-descriptions-item v-if="detailDialog.data.exempted" label="豁免原因" :span="2">
							{{ detailDialog.data.exemption_reason || '-' }}
						</el-descriptions-item>
					</el-descriptions>
				</el-card>

				<!-- 合同天数差异 & 签单 -->
				<el-card shadow="never" class="detail-card" style="margin-top:15px;"
					v-if="detailDialog.data.salary_type === 1 && detailDialog.data.sign_status !== 2">
					<div slot="header"><span>合同天数差异</span></div>
					<el-descriptions :column="2" border>
						<el-descriptions-item label="合同天数">{{ detailDialog.data.contract_days }}</el-descriptions-item>
						<el-descriptions-item label="应出勤天数">{{ detailDialog.data.should_days }}</el-descriptions-item>
						<el-descriptions-item label="差异天数">
							<span
								:style="{ color: detailDialog.data.diff_days > 0 ? '#F56C6C' : '#67C23A', fontWeight: 'bold' }">
								{{ detailDialog.data.diff_days }} 天
							</span>
						</el-descriptions-item>
						<el-descriptions-item label="签单状态">
							<el-tag :type="getSignStatusTag(detailDialog.data.sign_status)">
								{{ getSignStatusText(detailDialog.data.sign_status) }}
							</el-tag>
						</el-descriptions-item>
					</el-descriptions>

					<view v-if="detailDialog.data.sign_status === 1 && detailDialog.data.signature_url"
						style="margin-top:15px;">
						<p style="margin-bottom:8px;">签名图片：</p>
						<el-image :src="detailDialog.data.signature_url"
							style="width: 240px; height: 120px; border: 1px solid #ddd;"
							:preview-src-list="[detailDialog.data.signature_url]"></el-image>
						<p style="margin-top:10px;color:#666;">
							签单日期：{{ detailDialog.data.sign_date ? vk.pubfn.timeFormat(new Date(detailDialog.data.sign_date), 'yyyy-MM-dd hh:mm') : '-' }}
						</p>
					</view>

					<view v-else-if="detailDialog.data.sign_status === 0" style="margin-top:15px;">
						<el-alert title="该员工存在合同天数差异，请在小程序端完成签单" type="warning" :closable="false"></el-alert>
					</view>
				</el-card>
			</view>
			<template v-slot:footer>
				<el-button type="primary" plain size="small" @click="editFromDetail">编辑汇总</el-button>
				<el-button @click="detailDialog.show = false">关闭</el-button>
			</template>
		</vk-data-dialog>
	</view>
</template>

<script>
	let vk = uni.vk;
	let originalForms = {};
	const colWidth = 200;

	// 当前月份
	let nowy = new Date().getFullYear();
	let nowm = new Date().getMonth();
	nowm = nowm > 9 ? nowm : `0${nowm}`;
	const nowym = `${nowy}-${nowm}`;

	export default {
		data() {
			return {
				pageSizes: [1, 5, 10, 20, 50, 100, 500, 1000],

				// ========== 表格 ==========
				table1: {
					action: "admin/hrm/attendance/sys/monthlyAttendance/getList",
					// 参考官方文档改为 customRightBtns
					customRightBtns: [{
							title: '详细',
							type: 'primary',
							icon: 'el-icon-tickets',
							show: () => this.$hasRole('admin') || this.$hasPermission('hrm-attendance-view'),
							onClick: (item) => {
								this.onDetail(item);
							}
						},
						{
							title: '编辑',
							type: 'primary',
							icon: 'el-icon-edit',
							show: () => this.$hasRole('admin') || this.$hasPermission('hrm-attendance-add'),
							onClick: (item) => {
								this.updateBtn({
									item
								});
							}
						},
						{
							title: '转为计薪',
							type: 'warning',
							icon: 'el-icon-money',
							show: (item) => {
								const hasPermission = this.$hasRole('admin') || this.$hasPermission(
									'hrm-attendance-add');
								return hasPermission && item.overtime_minutes > 0;
							},
							onClick: (item) => {
								this.transferToPaid(item);
							}
						}
					],
					columns: [{
							key: "attendance_ym",
							title: "考勤月份",
							type: "text",
							fixed: true,
							width: colWidth - 100
						},
						{
							key: "employee_id",
							title: "员工工号",
							type: "text",
							fixed: true,
							width: colWidth - 100
						},
						{
							key: "card",
							title: "身份证号码",
							type: "text",
							fixed: true,
							width: colWidth - 30
						},
						{
							key: "employee_name",
							title: "员工姓名",
							type: "text",
							fixed: true,
							width: colWidth - 50,
							formatter: (val, row) => row.employees ? row.employees.employee_name : (
								row.employee_name || '')
						},
						{
							key: "salary_type",
							title: "计薪方式",
							type: "tag",
							width: colWidth - 100,
							data: [{
									value: 1,
									label: "月薪",
									tagType: ""
								},
								{
									value: 2,
									label: "日薪",
									tagType: "success"
								},
								{
									value: 3,
									label: "时薪",
									tagType: "warning"
								}
							]
						},
						{
							key: "should_days",
							title: "应出勤天数",
							type: "number",
							width: colWidth - 60
						},
						{
							key: "actual_days",
							title: "实出勤天数",
							type: "number",
							width: colWidth - 60
						},
						{
							key: "should_minutes",
							title: "应出勤时长",
							type: "text",
							width: colWidth - 20,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "actual_minutes",
							title: "实际出勤时长",
							type: "text",
							width: colWidth - 20,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "overtime_minutes",
							title: "实际加班时长",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "late_minutes",
							title: "迟到",
							type: "number",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "early_minutes",
							title: "早退",
							type: "number",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "absent_minutes",
							title: "旷工",
							type: "number",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "overtime_compensatory_minutes",
							title: "调休加班",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "overtime_paid_minutes",
							title: "计薪加班",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "leave_minutes",
							title: "请假",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "trip_minutes",
							title: "出差",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "outing_minutes",
							title: "外出",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "compensatory_minutes",
							title: "调休",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => vk.myfn.formatMinutes(val)
						},
						{
							key: "exempted",
							title: "豁免",
							type: "tag",
							width: colWidth - 100,
							data: [{
									value: true,
									label: "豁免",
									tagType: "info"
								},
								{
									value: false,
									label: "正常",
									tagType: "success"
								}
							]
						},
						{
							key: "full_attendance",
							title: "全勤",
							type: "tag",
							width: colWidth - 100,
							data: [{
									value: true,
									label: "是",
									tagType: "success"
								},
								{
									value: false,
									label: "否",
									tagType: "info"
								}
							]
						},
						{
							key: "update_date",
							title: "更新时间",
							type: "time",
							width: colWidth,
							show: ["detail"]
						},
						{
							key: "users.nickname",
							title: "更新人",
							type: "text",
							width: colWidth,
							show: ["detail"]
						}
					],
					multipleSelection: [],
					selectItem: ""
				},

				// ========== 查询 ==========
				queryForm1: {
					formData: {
						attendance_ym: nowym
					},
					columns: [{
							key: "attendance_ym",
							title: "考勤月份",
							type: "date",
							dateType: "month",
							valueFormat: "yyyy-MM",
							format: "yyyy-MM",
							width: colWidth,
							mode: "="
						},
						{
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
							key: "salary_type",
							title: "计薪方式",
							type: "select",
							width: colWidth - 100,
							data: [{
									value: 1,
									label: "月薪"
								},
								{
									value: 2,
									label: "日薪"
								},
								{
									value: 3,
									label: "时薪"
								}
							],
							mode: "="
						},
						{
							key: "exempted",
							title: "豁免",
							type: "select",
							width: colWidth - 100,
							data: [{
									value: true,
									label: "豁免"
								},
								{
									value: false,
									label: "正常"
								}
							],
							mode: "="
						},
						{
							key: "overtime_minutes",
							title: "实际加班时长",
							type: "select",
							width: colWidth - 100,
							data: [{
								value: 0,
								label: "大于0"
							}],
							mode: ">"
						}
					]
				},

				// ========== 编辑弹窗 ==========
				form1: {
					data: {
						should_days: 0,
						actual_days: 0,
						should_minutes: 0,
						actual_minutes: 0,
						late_minutes: 0,
						early_minutes: 0,
						absent_minutes: 0,
						overtime_minutes: 0,
						overtime_compensatory_minutes: 0,
						overtime_paid_minutes: 0,
						leave_minutes: 0,
						trip_minutes: 0,
						outing_minutes: 0,
						compensatory_minutes: 0
					},
					props: {
						action: "admin/hrm/attendance/sys/monthlyAttendance/updateMonth",
						formType: "update",
						title: "编辑月度汇总",
						show: false,
						columns: [{
								key: "should_days",
								title: "应出勤天数",
								type: "number",
								width: 300,
								min: 0
							},
							{
								key: "actual_days",
								title: "实出勤天数",
								type: "number",
								width: 300,
								min: 0
							},
							{
								key: "should_minutes",
								title: "应出勤时长",
								type: "number",
								width: 300,
								min: 0
							},
							{
								key: "actual_minutes",
								title: "实际出勤时长",
								type: "number",
								width: 300,
								min: 0
							},
							{
								key: "overtime_minutes",
								title: "实际加班时长",
								type: "number",
								width: 300,
								min: 0
							},
							{
								key: "late_minutes",
								title: "迟到",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							},
							{
								key: "early_minutes",
								title: "早退",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							},
							{
								key: "absent_minutes",
								title: "旷工",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							},
							{
								key: "overtime_compensatory_minutes",
								title: "调休加班",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							},
							{
								key: "overtime_paid_minutes",
								title: "计薪加班",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							},
							{
								key: "leave_minutes",
								title: "请假",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							},
							{
								key: "trip_minutes",
								title: "出差",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							},
							{
								key: "outing_minutes",
								title: "外出",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							},
							{
								key: "compensatory_minutes",
								title: "调休",
								type: "number",
								width: 300,
								min: 0,
								unit: "分钟"
							}
						],
						rules: {}
					}
				},

				// ========== 详情 ==========
				detailDialog: {
					show: false,
					title: '月度考勤汇总详情',
					data: null
				},

				// ========== 生成 ==========
				generateDialog: {
					show: false
				},
				generateForm: {
					attendance_ym: nowym,
					employee_ids: []
				},
				generateRules: {
					attendance_ym: [{
						required: true,
						message: '请选择考勤月份',
						trigger: 'blur'
					}]
				},
				generateLoading: false
			};
		},
		onLoad() {
			originalForms = {
				form1: vk.pubfn.copyObject(this.form1)
			};
		},
		methods: {
			init(options) {
				originalForms["form1"] = vk.pubfn.copyObject(this.form1);
			},
			search() {
				this.$refs.table1.search();
			},
			refresh() {
				this.$refs.table1.refresh();
			},
			resetForm() {
				this.init();
			},
			currentChange(val) {
				this.table1.selectItem = val;
			},
			selectionChange(list) {
				this.table1.multipleSelection = list;
			},

			/**
			 * 单条转换为计薪加班
			 */
			async transferToPaid(item) {
				if (!item || item.overtime_minutes <= 0) {
					return vk.toast('该员工没有可转换的加班时长');
				}

				const confirm = await new Promise(resolve => {
					vk.confirm(
						`确认将 ${item.employee_name || item.employee_id} 的总加班时长（${vk.myfn.formatMinutes(item.overtime_minutes)}）转为计薪加班吗？`,
						'提示', '确定', '取消',
						(res) => resolve(res.confirm)
					);
				});
				if (!confirm) return;

				try {
					vk.showLoading('处理中...');

					// 按照要求，overtime_paid_minutes 直接等于 overtime_minutes
					await vk.callFunction({
						url: 'admin/hrm/attendance/sys/monthlyAttendance/updateMonth',
						data: {
							_id: item._id,
							overtime_paid_minutes: item.overtime_minutes
						}
					});
					vk.toast('转换成功');
					this.refresh();
				} catch (e) {
					vk.alert('转换失败：' + e.message);
				} finally {
					vk.hideLoading();
				}
			},

			/**
			 * 批量转换为计薪加班
			 */
			async batchTransferToPaid() {
				const items = this.table1.multipleSelection;
				if (items.length === 0) {
					return vk.toast('请先选择要转换的员工');
				}

				const validItems = items.filter(it => it.overtime_minutes > 0);
				if (validItems.length === 0) {
					return vk.toast('选中的员工没有可转换的加班时长');
				}

				const confirm = await new Promise(resolve => {
					vk.confirm(
						`确定要将选中的 ${validItems.length} 名员工的总加班时长全部转为计薪加班吗？`,
						'提示', '确定', '取消',
						(res) => resolve(res.confirm)
					);
				});
				if (!confirm) return;

				try {
					vk.showLoading('批量处理中...');

					// 只传 _id 数组给后台即可，后台自己去查对应的 overtime_minutes 来计算
					const ids = validItems.map(it => it._id);

					const res = await vk.callFunction({
						url: 'admin/hrm/attendance/sys/monthlyAttendance/batchUpdateToPaid',
						data: {
							ids: ids
						}
					});

					if (res.code === 0) {
						vk.alert(res.msg || `成功转换 ${validItems.length} 条记录`);
						this.table1.multipleSelection = [];
						this.refresh();
					} else {
						vk.toast(res.msg || '批量转换失败');
					}
				} catch (e) {
					vk.alert('批量转换失败：' + e.message);
				} finally {
					vk.hideLoading();
				}
			},

			/**
			 * 表格「编辑」按钮 -> 打开编辑弹窗
			 */
			updateBtn({
				item
			}) {
				this.openEditDialog(item);
			},

			/**
			 * 打开编辑弹窗
			 */
			openEditDialog(item) {
				if (!item) return;
				const employeeName = item.employees ? item.employees.employee_name : (item.employee_name || '');
				const data = {
					_id: item._id
				};
				this.form1.props.columns.forEach(col => {
					data[col.key] = vk.pubfn.isNull(item[col.key]) ? 0 : Number(item[col.key]) || 0;
				});
				this.form1.data = data;
				this.form1.props.title = `编辑月度汇总(分钟) - ${item.attendance_ym || ''} ${employeeName}`.trim();
				this.form1.props.show = true;
				this.$nextTick(() => {
					if (this.$refs.form1 && this.$refs.form1.clearValidate) this.$refs.form1.clearValidate();
				});
			},

			/**
			 * 从详情弹窗进入编辑
			 */
			editFromDetail() {
				this.detailDialog.show = false;
				this.openEditDialog(this.detailDialog.data);
			},

			/**
			 * 表单提交成功
			 */
			form1Success(res) {
				this.form1.props.show = false;
				vk.toast(res && res.msg ? res.msg : '保存成功', 'success');
				this.refresh();
			},

			deleteBtn({
				item,
				deleteFn
			}) {
				deleteFn({
					action: "admin/hrm/attendance/sys/monthlyAttendance/delete",
					data: {
						_id: item._id
					}
				});
			},

			onDetail(item) {
				this.detailDialog.data = {
					...item,
					employee_name: item.employees ? item.employees.employee_name : (item.employee_name || '')
				};
				this.detailDialog.show = true;
			},

			getSalaryTypeTag(type) {
				const map = {
					1: '',
					2: 'success',
					3: 'warning'
				};
				return map[type] || '';
			},
			getSalaryTypeText(type) {
				const map = {
					1: '月薪',
					2: '日薪',
					3: '时薪'
				};
				return map[type] || '月薪';
			},
			getSignStatusTag(status) {
				const map = {
					0: 'warning',
					1: 'success',
					2: 'info'
				};
				return map[status] || 'info';
			},
			getSignStatusText(status) {
				const map = {
					0: '待签单',
					1: '已签单',
					2: '无需签单'
				};
				return map[status] || '未知';
			},

			showGenerateDialog() {
				this.generateForm.attendance_ym = nowym;
				this.generateForm.employee_ids = [];
				this.generateDialog.show = true;
				this.$nextTick(() => {
					if (this.$refs.generateFormRef) this.$refs.generateFormRef.clearValidate();
				});
			},

			async doGenerate() {
				const valid = await this.$refs.generateFormRef.validate().catch(() => false);
				if (!valid) return;
				this.generateLoading = true;
				try {
					const params = {
						attendance_ym: this.generateForm.attendance_ym
					};
					if (this.generateForm.employee_ids.length > 0) {
						params.employee_ids = this.generateForm.employee_ids;
					}
					const res = await vk.callFunction({
						url: 'admin/hrm/attendance/sys/calcMonthlyAttendance',
						data: params
					});
					if (res.code === 0) {
						vk.alert(res.msg, '提示', () => {
							this.generateDialog.show = false;
							this.refresh();
						});
					} else {
						vk.toast(res.msg || '生成失败');
					}
				} catch (e) {
					vk.toast('请求异常');
				} finally {
					this.generateLoading = false;
				}
			},

			async exportExcelAll() {
				const {
					attendance_ym
				} = this.queryForm1.formData;
				if (vk.pubfn.isNull(attendance_ym)) {
					return vk.alert('请先选择考勤月份');
				}

				uni.showLoading({
					title: '正在获取数据...'
				});

				try {
					const res = await vk.callFunction({
						url: 'admin/hrm/attendance/sys/monthlyAttendance/getList',
						data: {
							formData: this.queryForm1.formData,
							pageIndex: 1,
							pageSize: -1
						}
					});
					if (res.code !== 0) {
						uni.hideLoading();
						return vk.alert(res.msg || '获取数据失败');
					}
					const listData = res.rows || [];
					if (listData.length === 0) {
						uni.hideLoading();
						return vk.alert('无数据可导出');
					}

					const ExcelJS = require('exceljs');
					const FileSaver = require('file-saver');

					const workbook = new ExcelJS.Workbook();
					const worksheet = workbook.addWorksheet('月度考勤汇总', {
						views: [{
							state: 'frozen',
							ySplit: 1
						}]
					});

					const columnDefs = [{
							header: '序号',
							key: 'index',
							width: 8
						},
						{
							header: '考勤月份',
							key: 'attendance_ym',
							width: 12
						},
						{
							header: '员工工号',
							key: 'employee_id',
							width: 15
						},
						{
							header: '身份证号码',
							key: 'card',
							width: 22
						},
						{
							header: '员工姓名',
							key: 'employee_name',
							width: 12
						},
						{
							header: '计薪方式',
							key: 'salary_type',
							width: 10
						},
						{
							header: '应出勤天数',
							key: 'should_days',
							width: 12
						},
						{
							header: '实出勤天数',
							key: 'actual_days',
							width: 12
						},
						{
							header: '应出勤时长',
							key: 'should_minutes',
							width: 12
						},
						{
							header: '实际出勤时长',
							key: 'actual_minutes',
							width: 12
						},
						{
							header: '实际加班时长',
							key: 'overtime_minutes',
							width: 12
						},
						{
							header: '迟到(分)',
							key: 'late_minutes',
							width: 10
						},
						{
							header: '早退(分)',
							key: 'early_minutes',
							width: 10
						},
						{
							header: '旷工(分)',
							key: 'absent_minutes',
							width: 10
						},
						{
							header: '调休加班(分)',
							key: 'overtime_compensatory_minutes',
							width: 14
						},
						{
							header: '计薪加班(分)',
							key: 'overtime_paid_minutes',
							width: 14
						},
						{
							header: '请假(分)',
							key: 'leave_minutes',
							width: 10
						},
						{
							header: '出差(分)',
							key: 'trip_minutes',
							width: 10
						},
						{
							header: '外出(分)',
							key: 'outing_minutes',
							width: 10
						},
						{
							header: '调休(分)',
							key: 'compensatory_minutes',
							width: 10
						},
						{
							header: '是否豁免',
							key: 'exempted',
							width: 10
						},
						{
							header: '全勤',
							key: 'full_attendance',
							width: 10
						}
					];
					worksheet.columns = columnDefs;

					const SALARY_TYPE_MAP = {
						1: '月薪',
						2: '日薪',
						3: '时薪'
					};

					listData.forEach((item, idx) => {
						worksheet.addRow({
							index: idx + 1,
							attendance_ym: item.attendance_ym,
							employee_id: item.employee_id,
							card: item.card,
							employee_name: item.employees ? item.employees.employee_name : (item
								.employee_name || ''),
							salary_type: SALARY_TYPE_MAP[item.salary_type] || '',
							should_days: item.should_days,
							actual_days: item.actual_days,
							should_minutes: vk.myfn.formatMinutes(item.should_minutes),
							actual_minutes: vk.myfn.formatMinutes(item.actual_minutes),
							late_minutes: item.late_minutes,
							early_minutes: item.early_minutes,
							absent_minutes: item.absent_minutes,
							overtime_minutes: vk.myfn.formatMinutes(item.overtime_minutes),
							overtime_compensatory_minutes: item.overtime_compensatory_minutes || 0,
							overtime_paid_minutes: item.overtime_paid_minutes || 0,
							leave_minutes: item.leave_minutes,
							trip_minutes: item.trip_minutes,
							outing_minutes: item.outing_minutes,
							compensatory_minutes: item.compensatory_minutes,
							exempted: item.exempted ? '豁免' : '正常',
							full_attendance: item.full_attendance ? '是' : '否'
						});
					});

					uni.showLoading({
						title: '正在生成文件...'
					});
					const buffer = await workbook.xlsx.writeBuffer();
					const blob = new Blob([buffer], {
						type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
					});
					FileSaver.saveAs(blob, `${attendance_ym}月度考勤汇总.xlsx`);

					uni.hideLoading();
					vk.alert('导出成功！');
				} catch (err) {
					console.error('导出失败:', err);
					uni.hideLoading();
					vk.alert(err.message || '导出失败，请重试');
				}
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