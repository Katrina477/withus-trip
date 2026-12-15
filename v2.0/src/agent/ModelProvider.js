export class MockProvider {
  async createProposal(text) {
    if (/早|起床|睡|累|休息/.test(text))
      return "有成员希望适当推迟集合时间，并增加一段自由休息时间。大家愿意一起看看可调整的安排吗？";
    if (/贵|预算|钱|消费/.test(text))
      return "有成员希望增加一些低预算的活动选项，建议一起商量每日消费范围。";
    if (/独处|自己|自由/.test(text))
      return "有成员希望留出可自由选择的时段，大家可以分开探索，再约时间相聚。";
    return "有成员希望为接下来的安排保留更多选择空间，建议一起确认哪些活动共同参与、哪些自由选择。";
  }
}
// Future providers must call a secure backend. Never store API keys on the client.
export function getModelProvider() {
  return new MockProvider();
}
