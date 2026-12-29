using UnrealBuildTool;
public class RazorfallEditorTarget : TargetRules
{
	public RazorfallEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor; DefaultBuildSettings = BuildSettingsVersion.V8; IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_9;
		ExtraModuleNames.Add("Razorfall");
	}
}
