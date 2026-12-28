<template>
	<view class="page-body">
		<!-- 查询 -->
		<vk-data-table-query ref="queryForm1" v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search" @reset="resetForm">
			<template v-slot:invoice_date>
				<vk-data-input-date-time v-model="queryForm1.formData.invoice_date" type="daterange"
					@change="(val) => onDateChange(val, 'invoice_date')"></vk-data-input-date-time>
			</template>
			<template v-slot:receipt_date>
				<vk-data-input-date-time v-model="queryForm1.formData.receipt_date" type="daterange"
					@change="(val) => onDateChange(val, 'receipt_date')"></vk-data-input-date-time>
			</template>
		</vk-data-table-query>
		<!-- 按钮区 -->
		<view>
			<el-row>
				<el-button type="success" size="small" icon="el-icon-circle-plus-outline"
					v-if="$hasRole('admin') || $hasPermission('finance-receivable-add')" @click="addBtn">添加</el-button>

				<el-button type="primary" size="small" icon="el-icon-edit-outline"
					v-if="$hasRole('admin') || $hasPermission('finance-receivable-view')"
					@click="exportExcelAll">导出全部</el-button>

				<el-upload style="display: inline-block; margin-left: 20rpx; margin-right: 20rpx;" accept=".xlsx, .xls"
					:auto-upload="false" :limit="1" :show-file-list="false" :file-list="fileList"
					v-if="$hasRole('admin') || $hasPermission('finance-receivable-add')" :on-change="handleChange"
					action="">
					<el-button type="primary" size="small" icon="el-icon-upload2">导入excel</el-button>
				</el-upload>

				<el-button type="primary" size="small" icon="el-icon-tickets"
					v-if="$hasRole('admin') || $hasPermission('finance-receivable-add')"
					@click="exportExcelModel">下载模版</el-button>

				<el-button type="warning" size="small" icon="el-icon-s-check"
					v-if="$hasRole('admin') || $hasPermission('finance-voucher-add')"
					@click="openVoucherDialog">生成凭证</el-button>
			</el-row>
		</view>

		<!-- 表格 -->
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:custom-right-btns="table1.customRightBtns" :selection="true" :row-no="true" :pagination="true"
			@update="updateBtn" @delete="deleteBtn" @current-change="currentChange"
			@selection-change="selectionChange"></vk-data-table>

		<!-- 添加/编辑 -->
		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="750px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form ref="form1" v-model="form1.data" :rules="form1.props.rules" :action="form1.props.action"
				:form-type="form1.props.formType" :columns="form1.props.columns" label-width="110px" :inline="true"
				:columnsNumber="2" :border="true" @success="form1.props.show = false; refresh();"></vk-data-form>
		</vk-data-dialog>

		<!-- 添加收款记录 -->
		<vk-data-dialog v-model="receiptForm.props.show" title="添加收款记录" width="600px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form ref="receiptForm" v-model="receiptForm.data" :rules="receiptForm.props.rules"
				:action="receiptForm.props.action" form-type="add" :columns="receiptForm.props.columns"
				label-width="110px" :columnsNumber="1"
				@success="receiptForm.props.show = false; refresh();"></vk-data-form>
		</vk-data-dialog>

		<!-- 生成凭证 -->
		<vk-data-dialog v-model="voucherDialog.show" title="生成凭证" width="600px" mode="form"
			:close-on-click-modal="false">
			<el-form :model="voucherDialog.form" label-width="110px">
				<el-form-item label="日记账账户">
					<el-select v-model="voucherDialog.form.account_id" placeholder="请选择账户" style="width: 100%;">
						<el-option v-for="item in paymentWays" :key="item._id" :label="item.name"
							:value="item._id"></el-option>
					</el-select>
				</el-form-item>
				<el-form-item label="摘要">
					<el-input v-model="voucherDialog.form.summary" placeholder="请输入摘要"></el-input>
				</el-form-item>
				<el-form-item label="已选记录">
					<view>{{ voucherDialog.sourceIds.length }} 条应收记录</view>
				</el-form-item>
				<el-form-item>
					<el-button type="primary" @click="submitVoucher">确定生成</el-button>
					<el-button @click="voucherDialog.show = false">取消</el-button>
				</el-form-item>
			</el-form>
		</vk-data-dialog>

		<vk-data-dialog v-model="detailDialog.show" title="应收详情" width="900px" mode="form"
			:close-on-click-modal="false">
			<el-descriptions :column="2" border>
				<el-descriptions-item
					label="负责人">{{ detailDialog.row.employees && detailDialog.row.employees.employee_name }}</el-descriptions-item>
				<el-descriptions-item label="年份">{{ detailDialog.row.year }}</el-descriptions-item>
				<el-descriptions-item
					label="月份">{{ detailDialog.row.month ? detailDialog.row.month + "月" : "" }}</el-descriptions-item>
				<el-descriptions-item
					label="客户名称">{{ detailDialog.row.customers && detailDialog.row.customers.name }}</el-descriptions-item>
				<el-descriptions-item
					label="合作公司">{{ detailDialog.row.companys && detailDialog.row.companys.company_name }}</el-descriptions-item>
				<el-descriptions-item
					label="款项分类">{{ detailDialog.row.categories && detailDialog.row.categories.name }}</el-descriptions-item>
				<el-descriptions-item label="款项明细" :span="2">{{ detailDialog.row.detail }}</el-descriptions-item>
				<el-descriptions-item label="对帐原数">{{ detailDialog.row.reconcile_amount }}</el-descriptions-item>
				<el-descriptions-item label="加单">{{ detailDialog.row.add_order_amount }}</el-descriptions-item>
				<el-descriptions-item label="税点">{{ detailDialog.row.tax_amount }}</el-descriptions-item>
				<el-descriptions-item label="加单还款">{{ detailDialog.row.add_order_repay }}</el-descriptions-item>
				<el-descriptions-item label="其他">{{ detailDialog.row.other_amount }}</el-descriptions-item>
				<el-descriptions-item label="应收金额">{{ detailDialog.row.receivable_amount }}</el-descriptions-item>
				<el-descriptions-item label="状态">{{ statusText(detailDialog.row.status) }}</el-descriptions-item>
				<el-descriptions-item
					label="开票日期">{{ formatDate(detailDialog.row.invoice_date) }}</el-descriptions-item>
				<el-descriptions-item
					label="收款日期">{{ formatDate(detailDialog.row.receipt_date) }}</el-descriptions-item>
				<el-descriptions-item label="已收金额">{{ detailDialog.row.received_amount }}</el-descriptions-item>
				<el-descriptions-item label="未收金额">{{ detailDialog.row.unreceived_amount }}</el-descriptions-item>
				<el-descriptions-item
					label="收款途径">{{ detailDialog.row.paymentways && detailDialog.row.paymentways.name }}</el-descriptions-item>
				<el-descriptions-item label="凭证号">{{ detailDialog.row.voucher_no }}</el-descriptions-item>
				<el-descriptions-item label="备注" :span="2">{{ detailDialog.row.remark }}</el-descriptions-item>
				<el-descriptions-item
					label="最后修改人">{{ detailDialog.row.users && detailDialog.row.users.nickname }}</el-descriptions-item>
				<el-descriptions-item label="更新时间">{{ formatDate(detailDialog.row.update_date) }}</el-descriptions-item>
			</el-descriptions>
		</vk-data-dialog>
	</view>
</template>

<script>
	let vk = uni.vk;
	let originalForms = {};
	const colWidth = 160;

	export default {
		data() {
			return {
				detailDialog: {
					show: false,
					row: {}
				},
				fileList: [],
				paymentWays: [],
				table1: {
					action: "admin/finance/receivable/sys/getList",
					customRightBtns: [{
							title: "详细",
							type: "primary",
							icon: "el-icon-view",
							show: () => this.$hasRole("admin") || this.$hasPermission("finance-receivable-view"),
							onClick: (item) => {
								this.openDetail(item);
							}
						},
						{
							title: "编辑",
							type: "primary",
							icon: "el-icon-edit",
							show: (item) => {
								if (item.locked === 1) return false;
								return this.$hasRole("admin") || this.$hasPermission("finance-receivable-edit");
							},
							onClick: (item) => {
								this.updateBtn({
									item
								});
							}
						},
						{
							title: "收款",
							type: "success",
							icon: "el-icon-wallet",
							show: (item) => {
								if (item.locked === 1) return false;
								return this.$hasRole("admin") || this.$hasPermission("finance-voucher-add");
							},
							disabled: (item) => {
								return Number(item.unreceived_amount || 0) <= 0;
							},
							onClick: (item) => {
								this.openReceiptDialog(item);
							}
						},
						{
							title: "删除",
							type: "danger",
							icon: "el-icon-delete",
							show: (item) => {
								if (item.locked === 1) return false;
								return this.$hasRole("admin") || this.$hasPermission("finance-receivable-delete");
							},
							onClick: (item) => {
								this.$confirm("确定删除该应收记录吗？", "提示", {
									confirmButtonText: "确定",
									cancelButtonText: "取消",
									type: "warning"
								}).then(async () => {
									const res = await vk.callFunction({
										url: "admin/finance/receivable/sys/delete",
										title: "删除中...",
										data: {
											_id: item._id
										}
									});
									if (res.code === 0) {
										vk.toast("删除成功");
										this.refresh();
									} else {
										vk.alert(res.msg || "删除失败");
									}
								}).catch(() => {});
							}
						}
					],
					columns: [{
							key: "employees.employee_name",
							title: "负责人",
							type: "text",
							width: 100
						},
						{
							key: "year",
							title: "年份",
							type: "text",
							width: 80
						},
						{
							key: "month",
							title: "月份",
							type: "text",
							width: 70,
							formatter: (val) => val ? val + "月" : ""
						},
						{
							key: "customer_name",
							title: "客户名称",
							type: "text",
							width: 160
						},
						{
							key: "company_name",
							title: "合作公司",
							type: "text",
							width: 140
						},
						{
							key: "category_name",
							title: "款项分类",
							type: "text",
							width: 140
						},
						{
							key: "detail",
							title: "款项明细",
							type: "text",
							width: 180
						},
						{
							key: "reconcile_amount",
							title: "对帐原数",
							type: "number",
							width: 110
						},
						{
							key: "add_order_amount",
							title: "加单",
							type: "number",
							width: 90
						},
						{
							key: "tax_amount",
							title: "税点",
							type: "number",
							width: 90
						},
						{
							key: "add_order_repay",
							title: "加单还款",
							type: "number",
							width: 100
						},
						{
							key: "other_amount",
							title: "其他",
							type: "number",
							width: 90
						},
						{
							key: "receivable_amount",
							title: "应收金额",
							type: "number",
							width: 110
						},
						{
							key: "status",
							title: "状态",
							type: "text",
							width: 90,
							formatter: (val) => {
								const map = {
									1: "未开票",
									2: "未收款",
									3: "未收齐",
									4: "已收款"
								};
								return map[val] || "";
							}
						},
						{
							key: "invoice_date",
							title: "开票日期",
							type: "text",
							width: 110,
							formatter: (val) => this.formatDate(val)
						},
						{
							key: "receipt_date",
							title: "收款日期",
							type: "text",
							width: 110,
							formatter: (val) => this.formatDate(val)
						},
						{
							key: "received_amount",
							title: "已收金额",
							type: "number",
							width: 110
						},
						{
							key: "unreceived_amount",
							title: "未收金额",
							type: "number",
							width: 110
						},
						{
							key: "receipt_way_name",
							title: "收款途径",
							type: "text",
							width: 150
						},
						{
							key: "remark",
							title: "备注",
							type: "text",
							width: 160
						},
						{
							key: "voucher_no",
							title: "凭证号",
							type: "text",
							width: 140,
							show: ["row", "detail"]
						}
					],
					multipleSelection: [],
					selectItem: ""
				},
				queryForm1: {
					formData: {},
					columns: [{
							key: "owner_id",
							title: "负责人",
							type: "table-select",
							placeholder: "选择员工",
							width: 160,
							action: "admin/hrm/employees/sys/getList",
							multiple: false,
							columns: [{
									key: "employee_id",
									title: "工号",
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
									key: "employee_name",
									title: "员工姓名",
									type: "text",
									width: 150,
									mode: "%%"
								},
								{
									key: "employee_id",
									title: "工号",
									type: "text",
									width: 150,
									mode: "%%"
								}
							],
							formData: () => {
								return {
									status: 1
								};
							}
						},
						{
							key: "year",
							title: "年份",
							type: "select",
							width: 100,
							mode: "=",
							data: this.getYearOptions()
						},
						{
							key: "month",
							title: "月份",
							type: "select",
							width: 100,
							mode: "=",
							data: Array.from({
								length: 12
							}, (_, i) => ({
								value: i + 1,
								label: (i + 1) + "月"
							}))
						},
						{
							key: "customer_id",
							title: "客户名称",
							type: "remote-select",
							width: 180,
							action: "admin/finance/dictionary/sys/getList",
							props: {
								list: "rows",
								value: "_id",
								label: "name"
							},
							actionData: {
								type: "customer",
								status: 1,
								pageSize: 1000
							},
							showAll: true
						},
						{
							key: "company_id",
							title: "合作公司",
							type: "remote-select",
							width: 160,
							action: "admin/hrm/company/sys/getList",
							props: {
								list: "rows",
								value: "company_id",
								label: "company_name"
							},
							actionData: {
								pageSize: 1000
							},
							showAll: true
						},
						{
							key: "category_id",
							title: "款项分类",
							type: "remote-select",
							width: 180,
							action: "admin/finance/dictionary/sys/getList",
							props: {
								list: "rows",
								value: "_id",
								label: "name"
							},
							actionData: {
								type: "receivable_category",
								status: 1,
								pageSize: 1000
							},
							showAll: true
						},
						{
							key: "status",
							title: "状态",
							type: "select",
							width: 120,
							mode: "=",
							data: [{
									value: 1,
									label: "未开票"
								},
								{
									value: 2,
									label: "未收款"
								},
								{
									value: 3,
									label: "未收齐"
								},
								{
									value: 4,
									label: "已收款"
								}
							]
						},
						{
							key: "locked",
							title: "是否生成凭证",
							type: "select",
							width: 130,
							mode: "=",
							data: [{
									value: 0,
									label: "未生成"
								},
								{
									value: 1,
									label: "已生成"
								}
							]
						},
						{
							key: "invoice_date",
							title: "开票日期",
							type: "datetimerange",
							width: 240,
							mode: "[]"
						},
						{
							key: "receipt_date",
							title: "收款日期",
							type: "datetimerange",
							width: 240,
							mode: "[]"
						}
					]
				},
				form1: {
					data: {
						status: 1,
						received_amount: 0,
						unreceived_amount: 0
					},
					props: {
						action: "",
						columns: [{
								key: "owner_id",
								title: "负责人",
								type: "table-select",
								placeholder: "选择员工",
								width: colWidth,
								action: "admin/hrm/employees/sys/getList",
								multiple: false,
								columns: [{
										key: "employee_id",
										title: "工号",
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
										key: "employee_name",
										title: "员工姓名",
										type: "text",
										width: 150,
										mode: "%%"
									},
									{
										key: "employee_id",
										title: "工号",
										type: "text",
										width: 150,
										mode: "%%"
									}
								],
								formData: () => {
									return {
										status: 1
									};
								}
							},
							{
								key: "year",
								title: "年份",
								type: "select",
								width: colWidth,
								defaultValue: new Date().getFullYear(),
								data: this.getYearOptions()
							},
							{
								key: "month",
								title: "月份",
								type: "select",
								width: colWidth,
								defaultValue: new Date().getMonth() + 1,
								data: Array.from({
									length: 12
								}, (_, i) => ({
									value: i + 1,
									label: (i + 1) + "月"
								}))
							},
							{
								key: "customer_id",
								title: "客户名称",
								type: "remote-select",
								width: colWidth,
								action: "admin/finance/dictionary/sys/getList",
								props: {
									list: "rows",
									value: "_id",
									label: "name"
								},
								actionData: {
									type: "customer",
									status: 1,
									pageSize: 1000
								},
								showAll: true,
								watch: ({
									value,
									formData
								}) => {
									const item = this.getDictItem("customer", value);
									this.$set(this.form1.data, "customer_name", item ? item.name : "");
								}
							},
							{
								key: "company_id",
								title: "合作公司",
								type: "remote-select",
								width: 160,
								action: "admin/hrm/company/sys/getList",
								props: {
									list: "rows",
									value: "company_id",
									label: "company_name"
								},
								actionData: {
									pageSize: 1000
								},
								showAll: true
							},
							{
								key: "category_id",
								title: "款项分类",
								type: "remote-select",
								width: colWidth,
								action: "admin/finance/dictionary/sys/getList",
								props: {
									list: "rows",
									value: "_id",
									label: "name"
								},
								actionData: {
									type: "receivable_category",
									status: 1,
									pageSize: 1000
								},
								showAll: true,
								watch: ({
									value
								}) => {
									const item = this.getDictItem("receivable_category", value);
									this.$set(this.form1.data, "category_name", item ? item.name : "");
								}
							},
							{
								key: "reconcile_amount",
								title: "对帐原数",
								type: "number",
								precision: 2,
								width: colWidth,
								watch: () => this.calcFormAmount()
							},
							{
								key: "add_order_amount",
								title: "加单",
								type: "number",
								precision: 2,
								width: colWidth,
								watch: () => this.calcFormAmount()
							},
							{
								key: "tax_amount",
								title: "税点",
								type: "number",
								precision: 2,
								width: colWidth,
								watch: () => this.calcFormAmount()
							},
							{
								key: "add_order_repay",
								title: "加单还款",
								type: "number",
								precision: 2,
								width: colWidth,
								watch: () => this.calcFormAmount()
							},
							{
								key: "other_amount",
								title: "其他",
								type: "number",
								precision: 2,
								width: colWidth,
								watch: () => this.calcFormAmount()
							},
							{
								key: "receivable_amount",
								title: "应收金额",
								type: "number",
								precision: 2,
								width: colWidth,
								disabled: true
							},
							{
								key: "invoice_date",
								title: "开票日期",
								type: "date",
								dateType: "date",
								// valueFormat: "yyyy-MM-dd",
								width: colWidth
							},
							{
								key: "receipt_way_id",
								title: "收款途径",
								type: "remote-select",
								width: colWidth,
								action: "admin/finance/dictionary/sys/getList",
								props: {
									list: "rows",
									value: "_id",
									label: "name"
								},
								actionData: {
									type: "payment_way",
									status: 1,
									pageSize: 1000
								},
								showAll: true,
								watch: ({
									value
								}) => {
									const item = this.getDictItem("payment_way", value);
									this.$set(this.form1.data, "receipt_way_name", item ? item.name : "");
								}
							},
							{
								key: "received_amount",
								title: "已收金额",
								type: "number",
								precision: 2,
								width: colWidth,
								disabled: true
							},
							{
								key: "detail",
								title: "款项明细",
								type: "textarea",
								width: colWidth
							},
							{
								key: "unreceived_amount",
								title: "未收金额",
								type: "number",
								precision: 2,
								width: colWidth,
								disabled: true
							},
							{
								key: "remark",
								title: "备注",
								type: "textarea",
								width: colWidth,
								autosize: {
									minRows: 2,
									maxRows: 6
								}
							}
						],
						rules: {
							owner_name: [{
								required: true,
								message: "负责人不能为空",
								trigger: ["blur", "change"]
							}],
							year: [{
								required: true,
								message: "年份不能为空",
								trigger: ["blur", "change"]
							}],
							month: [{
								required: true,
								message: "月份不能为空",
								trigger: ["blur", "change"]
							}],
							customer_id: [{
								required: true,
								message: "客户不能为空",
								trigger: ["blur", "change"]
							}],
							category_id: [{
								required: true,
								message: "款项分类不能为空",
								trigger: ["blur", "change"]
							}],
							reconcile_amount: [{
								required: true,
								message: "对帐原数不能为空",
								trigger: ["blur", "change"]
							}]
						},
						formType: "",
						title: "",
						show: false
					}
				},
				receiptForm: {
					data: {
						receivable_id: "",
						receipt_amount: 0,
						receipt_date: new Date(),
						receipt_way_id: "",
						remark: ""
					},
					props: {
						action: "admin/finance/receivable/kh/confirmReceipt",
						columns: [{
								key: "receipt_amount",
								title: "收款金额",
								type: "number",
								precision: 2,
								width: colWidth * 2
							},
							{
								key: "receipt_date",
								title: "收款日期",
								type: "date",
								dateType: "date",
								valueFormat: "yyyy-MM-dd",
								width: colWidth * 2
							},
							{
								key: "receipt_way_id",
								title: "收款途径",
								type: "remote-select",
								width: colWidth * 2,
								clearable: false,
								action: "admin/finance/dictionary/sys/getList",
								props: {
									list: "rows",
									value: "_id",
									label: "name"
								},
								actionData: {
									type: "payment_way",
									status: 1,
									pageSize: 1000
								},
								showAll: true
							},
							{
								key: "remark",
								title: "备注",
								type: "textarea",
								width: colWidth * 2,
								autosize: {
									minRows: 2,
									maxRows: 6
								}
							}
						],
						rules: {
							receipt_amount: [{
								required: true,
								message: "收款金额不能为空",
								trigger: ["blur", "change"]
							}],
							receipt_date: [{
								required: true,
								message: "收款日期不能为空",
								trigger: ["blur", "change"]
							}]
						},
						show: false
					}
				},
				voucherDialog: {
					show: false,
					form: {
						account_id: "",
						summary: ""
					},
					sourceIds: []
				},
				dictCache: {}
			};
		},
		onLoad(options = {}) {
			this.options = options;
			this.init(options);
		},
		methods: {
			init(options) {
				originalForms["form1"] = vk.pubfn.copyObject(this.form1);
				this.loadPaymentWays();
			},
			openDetail(item) {
				this.detailDialog.row = item || {};
				this.detailDialog.show = true;
			},
			statusText(val) {
				const map = {
					1: "未开票",
					2: "未收款",
					3: "未收齐",
					4: "已收款"
				};
				return map[val] || "";
			},
			async loadPaymentWays() {
				const res = await vk.callFunction({
					url: "admin/finance/dictionary/sys/getList",
					data: {
						type: "payment_way",
						status: 1,
						pageSize: 1000
					},
					title: "加载账户..."
				});
				this.paymentWays = res.rows || [];
			},
			getDictItem(type, id) {
				const list = this.dictCache[type] || [];
				return list.find(item => item._id === id);
			},
			formatDate(val) {
				if (!val) return "";
				const d = new Date(val);
				if (isNaN(d.getTime())) return val;
				return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
			},
			calcFormAmount() {
				const d = this.form1.data || {};
				const n = v => Number(v || 0);
				const receivable = n(d.reconcile_amount) + n(d.add_order_amount) + n(d.tax_amount) + n(d.add_order_repay) +
					n(d.other_amount);
				const receivableAmount = Math.round(receivable * 100) / 100;
				const unreceived = Math.round((receivableAmount - n(d.received_amount)) * 100) / 100;
				this.$set(this.form1.data, "receivable_amount", receivableAmount);
				this.$set(this.form1.data, "unreceived_amount", unreceived);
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
			currentChange(val) {
				this.table1.selectItem = val;
			},
			selectionChange(list) {
				this.table1.multipleSelection = list || [];
			},
			addBtn() {
				this.resetForm();
				this.form1.data = {
					status: 1,
					received_amount: 0,
					unreceived_amount: 0,
					year: new Date().getFullYear(),
					month: new Date().getMonth() + 1
				};
				this.form1.props.action = "admin/finance/receivable/sys/add";
				this.form1.props.formType = "add";
				this.form1.props.title = "添加应收";
				this.form1.props.show = true;
			},
			updateBtn({
				item
			}) {
				this.form1.props.action = "admin/finance/receivable/sys/update";
				this.form1.props.formType = "update";
				this.form1.props.title = "编辑应收";
				this.form1.props.show = true;
				this.form1.data = item;
			},
			deleteBtn({
				item,
				deleteFn
			}) {
				deleteFn({
					action: "admin/finance/receivable/sys/delete",
					data: {
						_id: item._id
					}
				});
			},
			openReceiptDialog(item) {
				this.receiptForm.data = {
					receivable_id: item._id,
					receipt_amount: item.unreceived_amount || 0,
					receipt_date: new Date(),
					receipt_way_id: item.receipt_way_id || "",
					remark: ""
				};
				this.receiptForm.props.show = true;
			},
			openVoucherDialog() {
				const rows = this.table1.multipleSelection || [];
				if (rows.length === 0) return vk.toast("请先勾选应收记录");
				if (rows.some(r => r.locked === 1)) return vk.toast("所选记录中包含已生成凭证的记录");
				if (rows.some(r => r.status !== 4)) return vk.toast("只有已收款的应收记录才能生成凭证，请先收齐款项");

				// 从选中记录的收款途径自动带入 account_id
				const wayIds = [...new Set(rows.map(r => r.receipt_way_id).filter(Boolean))];
				let account_id = "";
				if (wayIds.length === 1) {
					account_id = wayIds[0];
				}

				this.voucherDialog.sourceIds = rows.map(r => r._id);
				this.voucherDialog.form = {
					account_id,
					summary: "应收款收款"
				};
				this.voucherDialog.show = true;
			},
			async submitVoucher() {
				const f = this.voucherDialog.form;
				if (!f.account_id) return vk.toast("请选择日记账账户");
				const res = await vk.callFunction({
					url: "admin/finance/voucher/kh/generate",
					title: "生成凭证中...",
					data: {
						source_type: "ar",
						source_ids: this.voucherDialog.sourceIds,
						account_id: f.account_id,
						summary: f.summary
					}
				});
				if (res.code === 0) {
					vk.toast("凭证已生成");
					this.voucherDialog.show = false;
					this.refresh();
				} else {
					vk.alert(res.msg || "生成凭证失败");
				}
			},
			// 导入
			async handleChange(file) {
				const typeObj = {
					owner_id: {
						title: "负责人工号",
						type: "text"
					},
					year: {
						title: "年份",
						type: "number"
					},
					month: {
						title: "月份",
						type: "number"
					},
					customer_name: {
						title: "客户名称",
						type: "text"
					},
					company_name: {
						title: "合作公司",
						type: "text"
					},
					category_name: {
						title: "款项分类",
						type: "text"
					},
					detail: {
						title: "款项明细",
						type: "text"
					},
					reconcile_amount: {
						title: "对帐原数",
						type: "number"
					},
					add_order_amount: {
						title: "加单",
						type: "number"
					},
					tax_amount: {
						title: "税点",
						type: "number"
					},
					add_order_repay: {
						title: "加单还款",
						type: "number"
					},
					other_amount: {
						title: "其他",
						type: "number"
					},
					invoice_date: {
						title: "开票日期",
						type: "text"
					},
					receipt_way_name: {
						title: "收款途径",
						type: "text"
					},
					remark: {
						title: "备注",
						type: "text"
					}
				};
				try {
					this.$iexcel.importExcel(file.raw, typeObj, async (rows) => {
						if (!rows || rows.length === 0) {
							return vk.alert("Excel中没有数据！");
						}
						const res = await vk.callFunction({
							url: "admin/finance/receivable/kh/import",
							title: "导入中...",
							data: {
								items: rows
							}
						});
						if (res.code === 0) {
							vk.alert(`成功导入 ${res.count || rows.length} 条`, "导入完成", () => this.refresh());
						} else {
							vk.alert(res.msg || "导入失败");
						}
					});
				} catch (e) {
					console.error("导入异常", e);
					vk.alert("导入过程发生异常，请重试");
				} finally {
					this.fileList = [];
				}
			},
			exportExcelModel() {
				this.$refs.table1.exportExcel({
					fileName: "应收帐款导入模版",
					title: "正在导出模版...",
					columns: [{
							key: "owner_id",
							title: "负责人工号",
							type: "text"
						}, {
							key: "employees.employee_name",
							title: "负责人姓名",
							type: "text"
						},
						{
							key: "year",
							title: "年份",
							type: "number"
						},
						{
							key: "month",
							title: "月份",
							type: "number"
						},
						{
							key: "customer_name",
							title: "客户名称",
							type: "text"
						},
						{
							key: "company_name",
							title: "合作公司",
							type: "text"
						},
						{
							key: "category_name",
							title: "款项分类",
							type: "text"
						},
						{
							key: "detail",
							title: "款项明细",
							type: "text"
						},
						{
							key: "reconcile_amount",
							title: "对帐原数",
							type: "number"
						},
						{
							key: "add_order_amount",
							title: "加单",
							type: "number"
						},
						{
							key: "tax_amount",
							title: "税点",
							type: "number"
						},
						{
							key: "add_order_repay",
							title: "加单还款",
							type: "number"
						},
						{
							key: "other_amount",
							title: "其他",
							type: "number"
						},
						{
							key: "invoice_date",
							title: "开票日期",
							type: "date",
							dateType: "date",
							valueFormat: "yyyy-MM-dd"
						},
						{
							key: "receipt_way_name",
							title: "收款途径",
							type: "text"
						},
						{
							key: "remark",
							title: "备注",
							type: "text"
						}
					],
					pageIndex: 1,
					pageSize: 1
				});
			},
			exportExcelAll() {
				this.$refs.table1.exportExcel({
					fileName: "应收帐款",
					title: "正在导出数据...",
					columns: this.table1.columns,
					pageIndex: 1,
					pageSize: -1
				});
			},
			getYearOptions() {
				const current = new Date().getFullYear();
				const start = current - 5;
				const arr = [];
				for (let y = current + 1; y >= start; y--) {
					arr.push({
						value: y,
						label: y + "年"
					});
				}
				return arr;
			},
			onDateChange(val, field) {
				vk.myfn.onDaterangeChange(this, val, field);
			}
		}
	};
</script>

<style lang="scss" scoped>
	.page-body {}
</style>