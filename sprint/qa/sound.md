> 历史记录。请以 [2.2 手术验收](2.2手术验收.md) 为准。[按原版本打开本页及当时的证据](../legacy-v2.1/qa/sound.md)。

# 音频验收记录

本地核验范围为 `src/sound.ts`、`tests/sound.test.ts`、`assets/{bgm,sfx}`。截至 2026-12-15，文件测量与调度测试通过。微信、抖音和浏览器的实际扬声器输出、触摸延迟、物理静音拨片与真实广告中断仍需上机验收。

## 文件实测

使用 FFmpeg 9.0.3 解码全部 33 个 MP3。游戏目录内每个文件均与 `research/redesign/real-assets` 对应源文件逐字节一致。此项置信度高。

| 配乐文件 | 使用场景 | 字节 | 综合响度 | 真峰值 |
|---|---|---:|---:|---:|
| `bgm_action_rush.mp3` | `gate`、`tower` | 164,651 | −15.4 LUFS | −1.7 dBTP |
| `bgm_chill_groove.mp3` | `home`、`screw`、`bus`、`harvest` | 158,174 | −15.6 LUFS | −3.1 dBTP |
| `bgm_crisis_tension.mp3` | `rescue` | 155,881 | −15.5 LUFS | −2.5 dBTP |

- 配乐共 478,706 字节，低于总纲的 500,000 字节上限。30 个音效共 159,243 字节，全量音频合计 637,949 字节。主包包含跨玩法共用的心跳，分包体积应以构建报告为准。
- 将音效解码为单声道 44.1 kHz 32 位浮点 PCM，合计 2,340,864 字节。各文件的采样峰值在 −2.429 至 −0.531 dBFS 之间。此数值不代表宿主运行内存、混音峰值或插值真峰值。
- `ebur128=peak=true` 显示两条原始录音的插值真峰值超过 −0.5 dBTP，分别为 `screw_ratchet_out` 的 −0.3 dBTP 和 `screw_box_complete` 的 −0.1 dBTP。运行时将基础增益分别设为 `0.83` 和 `0.93`，保留原始录音。若验收要求原始文件的真峰值也不高于 −0.5 dBTP，这两条仍需重新制母带。支持压缩器的 WebAudio 路径启用动态压缩，多声部叠加后的最终峰值需在目标设备另测。

在 `sprint/` 下复查文件与调度逻辑可执行以下命令。

```bash
./node_modules/.bin/tsx --test tests/sound.test.ts
for file in assets/{bgm,sfx}/*.mp3
do
  echo "$file"
  ffmpeg -nostdin -hide_banner -i "$file" -af ebur128=peak=true -f null - 2>&1 | tail -n 14
done
```

## 已验证的调度行为

20 项 Node 测试通过。接口模拟覆盖下列分支，对调度逻辑的置信度高，对实际手机兼容性的置信度待真机验证。

- `musicFor(mode)` 在场景就绪后预解码。仅首次用户手势 `unlock()` 后允许发声。音乐与音效可独立开关。切换到共用配乐的场景时延续同一声源。暂停期间停播，恢复时按循环偏移续播。
- `CuePlanner` 同时供实时混音和离线回放使用。重复动作在 32 毫秒内合并，高频流为 45 毫秒。重复触发会增加首次返回对象上的 `pulse`，不会推迟起音。回放应保留该对象，混音时只乘一次 `pulseGain(cue.pulse)`，上限为 1.35。
- WebAudio 保留 16 个音效声部与一条独立配乐。容量不足时先回收最老的低优先级声部，仅有一席时保留主音效。支持定时播放的宿主使用 8 毫秒淡出。高光或第 5 连击起，配乐增益在 12 毫秒内从 0.65 降至 0.28，从触发时算第 280 毫秒恢复至 0.65。缺少音量渐变接口的宿主用计时器近似恢复。
- 连击第 1–8 次按五声音阶上行，第 9–14 次按半音上行，第 15 次起混合相隔八度的两轨。连射只按 0–3 级微调，不叠加铃音。危险度达到 0.65 后自动驱动心跳，间隔从 720 毫秒缩至 330 毫秒，支持滤波的宿主将截止频率从 450 Hz 提至 5 kHz。回放可逐帧调用 `planner.danger(当前危险度, 毫秒时间)`。
- 模拟 10 轮手动暂停、系统中断和前后台事件交叠，所有暂停原因解除后才恢复单路配乐。微信恢复后 250 毫秒音频时钟仍停滞时，利用缓存的 MP3 重建一次上下文。重建后再次停滞且原生播放器可用时改走原生路径。读取或解码超过 3 秒允许重试，迟到超过 300 毫秒的动作音效丢弃。
- 低内存、微信无可用 WebAudio 和抖音走原生播放器，最多 8 个可复用的音效实例与 1 个配乐实例。原生路径按音量近似闪避，铃音的两八度倍速范围压缩到一个八度，心跳保留节奏和强弱变化。原生解码器的循环接缝和变速听感需另外确认。

连续上车的拥挤场景会保留升调，若两次音符间隔小于 95 毫秒，后续独立连击音的增益降至 57%。混音交付以解码后的 [视频检查结果](media-audit.json) 为准。

## 真机检查

1. 微信 iOS 高性能模式、普通模式与安卓低端机分别冷启动，记录首触至实际发声延迟。检查有声、仅音乐、仅音效、全部关闭四种偏好及重启后的行为。
2. 切换物理静音拨片，分别测试 WebAudio 与原生播放器。微信仅在完全切换到原生播放器后调用 `setInnerAudioOption({obeyMuteSwitch: true, mixWithOther: false})`。官方标明此选项与 `createWebAudioContext` 不兼容，不能由该设置推断 WebAudio 遵循拨片。
3. 分别将广告、来电、前后台切换交叠 10 次，在广告展示时关闭音乐、结束中断后再开启。确认没有重叠伴奏、过期音效、静音失效或卡死。
4. 六个玩法各运行至少两个配乐循环，听辨接缝、连续收取时的升调、低内存切换后的单路恢复，以及危机消失后心跳是否停止。

## 依据

- [项目总纲，2026-12，§1.4–1.5](../../research/redesign/00-总纲与GPT执行指令包.md) 与 [录音清单，2026-12，§A.2–A.4](../../research/redesign/06-真实音频资产库与付费精采规格单.md) 规定素材、映射和预算。文件测量在本机独立复核。
- [音频工程规范，2026-12，§7](../../research/redesign/03-神经声学音乐音效深度调研与资产规范.md) 规定声部、心跳与闪避参数。
- 平台行为以微信官方文档这一来源为依据，2026-12-15 通过 Context7 查阅了[音频指南](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/audio.html)、[解码回调](https://developers.weixin.qq.com/minigame/dev/api/media/audio/WebAudioContext.decodeAudioData.html)、[原生播放器倍速](https://developers.weixin.qq.com/minigame/dev/api/media/audio/InnerAudioContext.html)及[全局音频选项](https://developers.weixin.qq.com/minigame/dev/api/media/audio/wx.setInnerAudioOption.html)。
