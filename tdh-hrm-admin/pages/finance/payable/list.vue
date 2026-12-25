<template>
	<view class="page-body">
		<vk-data-table-query ref="queryForm1" v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search" @reset="resetForm">
			<template v-slot:payment_date>
				<vk-data-input-date-time v-model="queryForm1.formData.payment_date" type="daterange"
					@change="(val) => onDateChange(val, 'payment_date')"></vk-data-input-date-time>
			</template>
		</vk-data-table-query>

		<view>
			<el-row>
				<el-button type="success" size="small" icon="el-icon-circle-plus-outline"
					v-if="$hasRole('admin') || $hasPermission('finance-payable-add')" @click="addBtn">添加</el-button>
				<el-button type="primary" size="small" icon="el-icon-edit-outline"
					v-if="$hasRole('admin') || $hasPermission('finance-payable-view')"
					@click="exportExcelAll">导出全部</el-button>
				<el-upload style="display: inline-block; margin-left: 20rpx; margin-right: 20rpx;" accept=".xlsx, .xls"
					:auto-upload="false" :limit="1" :show-file-list="false" :file-list="fileList"
					v-if="$hasRole('admin') || $hasPermission('finance-payable-add')" :on-change="handleChange"
					action="">
					<el-button type="primary" size="small" icon="el-icon-upload2">导入excel</el-button>
				</el-upload>
				<el-button type="primary" size="small" icon="el-icon-tickets"
					v-if="$hasRole('admin') || $hasPermission('finance-payable-add')"
					@click="exportExcelModel">下载模版</el-button>
				<el-button type="warning" size="small" icon="el-icon-s-check"
					v-if="$hasRole('admin') || $hasPermission('finance-voucher-add')"
					@click="openVoucherDialog">生成凭证</el-button>
			</el-row>
		</view>

		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:custom-right-btns="table1.customRightBtns" :selection="true" :row-no="true" :pagination="true"
			@update="updateBtn" @delete="deleteBtn" @current-change="currentChange"
			@selection-change="selectionChange"></vk-data-table>

		<!-- 添加/编辑应付 -->
		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="900px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form ref="form1" v-model="form1.data" :rules="form1.props.rules" :action="form1.props.action"
				:form-type="form1.props.formType" :columns="form1.props.columns" label-width="110px" :inline="true"
				:columnsNumber="2" :border="true" @success="form1.props.show = false; refresh();"></vk-data-form>
		</vk-data-dialog>

		<!-- 付款记录 -->
		<vk-data-dialog v-model="paymentForm.props.show" title="添加付款记录" width="600px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form ref="paymentForm" v-model="paymentForm.data" :rules="paymentForm.props.rules"
				:action="paymentForm.props.action" form-type="add" :columns="paymentForm.props.columns"
				label-width="110px" :columnsNumber="1"
				@success="paymentForm.props.show = false; refresh();"></vk-data-form>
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
					<view>{{ voucherDialog.sourceIds.length }} 条应付记录</view>
				</el-form-item>
				<el-form-item>
					<el-button type="primary" @click="submitVoucher">确定生成</el-button>
					<el-button @click="voucherDialog.show = false">取消</el-button>
				</el-form-item>
			</el-form>
		</vk-data-dialog>

		<vk-data-dialog v-model="detailDialog.show" title="应付详情" width="900px" mode="form"
			:close-on-click-modal="false">
			<el-descriptions :column="2" border>
				<el-descriptions-item label="年份">{{ detailDialog.row.year }}</el-descriptions-item>
				<el-descriptions-item
					label="月份">{{ detailDialog.row.month ? detailDialog.row.month + "月" : "" }}</el-descriptions-item>
				<el-descriptions-item
					label="供应商">{{ detailDialog.row.suppliers && detailDialog.row.suppliers.name }}</el-descriptions-item>
				<el-descriptions-item label="8011原数">{{ detailDialog.row.original_8011 }}</el-descriptions-item>
				<el-descriptions-item label="对帐金额">{{ detailDialog.row.reconcile_amount }}</el-descriptions-item>
				<el-descriptions-item label="赞助费">{{ detailDialog.row.sponsor_amount }}</el-descriptions-item>
				<el-descriptions-item label="罚款">{{ detailDialog.row.fine_amount }}</el-descriptions-item>
				<el-descriptions-item label="应付金额">{{ detailDialog.row.payable_amount }}</el-descriptions-item>
				<el-descriptions-item label="状态">{{ payableStatusText(detailDialog.row.status) }}</el-descriptions-item>
				<el-descriptions-item
					label="付款日期">{{ formatDate(detailDialog.row.payment_date) }}</el-descriptions-item>
				<el-descriptions-item label="已付金额">{{ detailDialog.row.paid_amount }}</el-descriptions-item>
				<el-descriptions-item label="未付金额">{{ detailDialog.row.unpaid_amount }}</el-descriptions-item>
				<el-descriptions-item
					label="开票类型">{{ detailDialog.row.invoicetypes && detailDialog.row.invoicetypes.name }}</el-descriptions-item>
				<el-descriptions-item
					label="付款途径">{{ detailDialog.row.paymentways && detailDialog.row.paymentways.name }}</el-descriptions-item>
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
				bankAccounts: [],
				table1: {
					action: "admin/finance/payable/sys/getList",
					customRightBtns: [{
							title: "详细",
							type: "primary",
							icon: "el-icon-view",
							show: () => this.$hasRole("admin") || this.$hasPermission("finance-payable-view"),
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
								return this.$hasRole("admin") || this.$hasPermission("finance-payable-edit");
							},
							onClick: (item) => {
								this.updateBtn({
									item
								});
							}
						},
						{
							title: "付款",
							type: "success",
							icon: "el-icon-wallet",
							show: (item) => {
								if (item.locked === 1) return false;
								return this.$hasRole("admin") || this.$hasPermission("finance-voucher-add");
							},
							disabled: (item) => {
								return Number(item.unpaid_amount || 0) <= 0;
							},
							onClick: (item) => {
								this.openPayment(item);
							}
						},
						{
							title: "删除",
							type: "danger",
							icon: "el-icon-delete",
							show: (item) => {
								if (item.locked === 1) return false;
								return this.$hasRole("admin") || this.$hasPermission("finance-payable-delete");
							},
							onClick: (item) => {
								this.$confirm("确定删除该应付记录吗？", "提示", {
									confirmButtonText: "确定",
									cancelButtonText: "取消",
									type: "warning"
								}).then(async () => {
									const res = await vk.callFunction({
										url: "admin/finance/payable/sys/delete",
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
							key: "suppliers.name",
							title: "供应商",
							type: "text",
							width: 180
						},
						{
							key: "original_8011",
							title: "8011原数",
							type: "number",
							width: 110
						},
						{
							key: "reconcile_amount",
							title: "对帐金额",
							type: "number",
							width: 110
						},
						{
							key: "sponsor_amount",
							title: "赞助费",
							type: "number",
							width: 100
						},
						{
							key: "fine_amount",
							title: "罚款",
							type: "number",
							width: 100
						},
						{
							key: "payable_amount",
							title: "应付金额",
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
									1: "未付款",
									2: "未付完",
									3: "已付款"
								};
								return map[val] || "";
							}
						},
						{
							key: "payment_date",
							title: "付款日期",
							type: "text",
							width: 110,
							formatter: (val) => this.formatDate(val)
						},
						{
							key: "paid_amount",
							title: "已付金额",
							type: "number",
							width: 110
						},
						{
							key: "unpaid_amount",
							title: "未付金额",
							type: "number",
							width: 110
						},
						{
							key: "invoicetypes.name",
							title: "开票类型",
							type: "text",
							width: 100
						},
						{
							key: "paymentways.name",
							title: "付款途径",
							type: "text",
							width: 160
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
							width: 150,
							show: ["row", "detail"]
						},
						{
							key: "users.nickname",
							title: "最后修改人",
							type: "text",
							width: 120,
							show: ["detail"]
						},
						{
							key: "update_date",
							title: "更新时间",
							type: "time",
							width: 160,
							show: ["detail"]
						}
					],
					multipleSelection: [],
					selectItem: ""
				},
				queryForm1: {
					formData: {},
					columns: [{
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
							key: "supplier_id",
							title: "供应商",
							type: "remote-select",
							width: 180,
							action: "admin/finance/dictionary/sys/getList",
							props: {
								list: "rows",
								value: "_id",
								label: "name"
							},
							actionData: {
								type: "supplier",
								status: 1,
								pageSize: 1000
							},
							showAll: true
						},
						{
							key: "invoice_type_id",
							title: "开票类型",
							type: "remote-select",
							width: 140,
							action: "admin/finance/dictionary/sys/getList",
							props: {
								list: "rows",
								value: "_id",
								label: "name"
							},
							actionData: {
								type: "invoice_type",
								status: 1,
								pageSize: 1000
							},
							showAll: true
						},
						{
							key: "payment_way_id",
							title: "付款途径",
							type: "remote-select",
							width: 180,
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
							key: "status",
							title: "状态",
							type: "select",
							width: 120,
							mode: "=",
							data: [{
									value: 1,
									label: "未付款"
								},
								{
									value: 2,
									label: "未付完"
								},
								{
									value: 3,
									label: "已付款"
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
							key: "payment_date",
							title: "付款日期",
							type: "datetimerange",
							width: 240,
							mode: "[]"
						}
					]
				},
				form1: {
					data: {
						status: 1,
						paid_amount: 0,
						unpaid_amount: 0
					},
					props: {
						action: "",
						columns: [{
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
								key: "supplier_id",
								title: "供应商",
								type: "remote-select",
								width: colWidth,
								action: "admin/finance/dictionary/sys/getList",
								props: {
									list: "rows",
									value: "_id",
									label: "name"
								},
								actionData: {
									type: "supplier",
									status: 1,
									pageSize: 1000
								},
								showAll: true
							},
							{
								key: "original_8011",
								title: "8011原数",
								type: "number",
								precision: 2,
								width: colWidth
							},
							{
								key: "reconcile_amount",
								title: "对帐金额",
								type: "number",
								precision: 2,
								width: colWidth,
								watch: () => this.calcPayableAmount()
							},
							{
								key: "sponsor_amount",
								title: "赞助费",
								type: "number",
								precision: 2,
								width: colWidth,
								watch: () => this.calcPayableAmount()
							},
							{
								key: "fine_amount",
								title: "罚款",
								type: "number",
								precision: 2,
								width: colWidth,
								watch: () => this.calcPayableAmount()
							},
							{
								key: "payable_amount",
								title: "应付金额",
								type: "number",
								precision: 2,
								width: colWidth,
								disabled: true
							},
							{
								key: "invoice_type_id",
								title: "开票类型",
								type: "remote-select",
								width: colWidth,
								action: "admin/finance/dictionary/sys/getList",
								props: {
									list: "rows",
									value: "_id",
									label: "name"
								},
								actionData: {
									type: "invoice_type",
									status: 1,
									pageSize: 1000
								},
								showAll: true
							},
							{
								key: "payment_way_id",
								title: "付款途径",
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
								showAll: true
							},
							{
								key: "paid_amount",
								title: "已付金额",
								type: "number",
								precision: 2,
								width: colWidth,
								disabled: true
							},
							{
								key: "unpaid_amount",
								title: "未付金额",
								type: "number",
								precision: 2,
								width: colWidth,
								disabled: true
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
							supplier_id: [{
								required: true,
								message: "供应商不能为空",
								trigger: ["blur", "change"]
							}],
							reconcile_amount: [{
								required: true,
								message: "对帐金额不能为空",
								trigger: ["blur", "change"]
							}]
						},
						formType: "",
						title: "",
						show: false
					}
				},
				paymentForm: {
					data: {
						payable_id: "",
						payment_amount: 0,
						payment_date: new Date(),
						payment_way_id: "",
						remark: ""
					},
					props: {
						action: "admin/finance/payable/kh/confirmPayment",
						columns: [{
								key: "payment_amount",
								title: "付款金额",
								type: "number",
								precision: 2,
								width: colWidth * 2
							},
							{
								key: "payment_date",
								title: "付款日期",
								type: "date",
								dateType: "date",
								valueFormat: "yyyy-MM-dd",
								width: colWidth * 2
							},
							{
								key: "payment_way_id",
								title: "付款途径",
								type: "remote-select",
								width: colWidth * 2,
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
							payment_amount: [{
								required: true,
								message: "付款金额不能为空",
								trigger: ["blur", "change"]
							}],
							payment_date: [{
								required: true,
								message: "付款日期不能为空",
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
				}
			};
		},
		onLoad(options = {}) {
			this.options = options;
			this.init(options);
		},
		methods: {
			init() {
				originalForms["form1"] = vk.pubfn.copyObject(this.form1);
				this.loadPaymentWays();
			},
			openDetail(item) {
				this.detailDialog.row = item || {};
				this.detailDialog.show = true;
			},
			payableStatusText(val) {
				const map = {
					1: "未付款",
					2: "未付完",
					3: "已付款"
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
			formatDate(val) {
				if (!val) return "";
				const d = new Date(val);
				if (isNaN(d.getTime())) return val;
				return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
			},
			calcPayableAmount() {
				const d = this.form1.data || {};
				const n = v => Number(v || 0);
				const payable = n(d.reconcile_amount) - n(d.sponsor_amount) - n(d.fine_amount);
				const payableAmount = Math.round(payable * 100) / 100;
				const unpaid = Math.round((payableAmount - n(d.paid_amount)) * 100) / 100;
				this.$set(this.form1.data, "payable_amount", payableAmount);
				this.$set(this.form1.data, "unpaid_amount", unpaid);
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
					paid_amount: 0,
					unpaid_amount: 0,
					year: new Date().getFullYear(),
					month: new Date().getMonth() + 1
				};
				this.form1.props.action = "admin/finance/payable/sys/add";
				this.form1.props.formType = "add";
				this.form1.props.title = "添加应付";
				this.form1.props.show = true;
			},
			updateBtn({
				item
			}) {
				this.form1.props.action = "admin/finance/payable/sys/update";
				this.form1.props.formType = "update";
				this.form1.props.title = "编辑应付";
				this.form1.props.show = true;
				this.form1.data = item;
			},
			deleteBtn({
				item,
				deleteFn
			}) {
				deleteFn({
					action: "admin/finance/payable/sys/delete",
					data: {
						_id: item._id
					}
				});
			},
			openPayment(item) {
				if (!item) return vk.toast("请选择应付记录");
				this.paymentForm.data = {
					payable_id: item._id,
					payment_amount: item.unpaid_amount || 0,
					payment_date: new Date(),
					payment_way_id: item.payment_way_id || "",
					remark: ""
				};
				this.paymentForm.props.show = true;
			},
			openVoucherDialog() {
				const rows = this.table1.multipleSelection || [];
				if (rows.length === 0) return vk.toast("请先勾选应付记录");
				if (rows.some(r => r.locked === 1)) return vk.toast("所选记录中包含已生成凭证的记录");
				if (rows.some(r => r.status !== 3)) return vk.toast("只有已付款的应付记录才能生成凭证，请先付清款项");

				const wayIds = [...new Set(rows.map(r => r.payment_way_id).filter(Boolean))];
				let account_id = "";
				if (wayIds.length === 1) {
					account_id = wayIds[0];
				}

				this.voucherDialog.sourceIds = rows.map(r => r._id);
				this.voucherDialog.form = {
					account_id,
					summary: "应付款付款"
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
						source_type: "ap",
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
			async handleChange(file) {
				const typeObj = {
					year: {
						title: "年份",
						type: "number"
					},
					month: {
						title: "月份",
						type: "number"
					},
					supplier_name: {
						title: "供应商",
						type: "text"
					},
					original_8011: {
						title: "8011原数",
						type: "number"
					},
					reconcile_amount: {
						title: "对帐金额",
						type: "number"
					},
					sponsor_amount: {
						title: "赞助费",
						type: "number"
					},
					fine_amount: {
						title: "罚款",
						type: "number"
					},
					invoice_type_name: {
						title: "开票类型",
						type: "text"
					},
					payment_way_name: {
						title: "付款途径",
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
							url: "admin/finance/payable/kh/import",
							title: "导入中...",
							data: {
								items: rows
							}
						});
						if (res.code === 0) {
							vk.alert(`成功导入 ${res.count || rows.length} 条`, "导入完成", () => this.refresh());
						} else {
							vk.alert(res.msg || "导入失败", "导入失败");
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
					fileName: "应付帐款导入模版",
					title: "正在导出模版...",
					columns: [{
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
							key: "supplier_name",
							title: "供应商",
							type: "text"
						},
						{
							key: "original_8011",
							title: "8011原数",
							type: "number"
						},
						{
							key: "reconcile_amount",
							title: "对帐金额",
							type: "number"
						},
						{
							key: "sponsor_amount",
							title: "赞助费",
							type: "number"
						},
						{
							key: "fine_amount",
							title: "罚款",
							type: "number"
						},
						{
							key: "invoice_type_name",
							title: "开票类型",
							type: "text"
						},
						{
							key: "payment_way_name",
							title: "付款途径",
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
					fileName: "应付帐款",
					title: "正在导出数据...",
					columns: this.table1.columns,
					pageIndex: 1,
					pageSize: -1
				});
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