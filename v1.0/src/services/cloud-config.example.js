// Copy to cloud-config.js only for local phone testing; never commit the real file.
// The HBuilderX release build can inject the same values automatically.
export const cloudConfig = {
  provider: "alipay",
  spaceId: "env-xxxxxxxx",
  spaceAppId: "2021xxxxxxxxxxxx",
  accessKey: "REPLACE_ME",
  secretKey: "REPLACE_ME",
  endpoint: "https://env-xxxxxxxx.api-hz.cloudbasefunction.cn",
};
