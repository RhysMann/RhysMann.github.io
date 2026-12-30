#include "RFGame.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Components/PostProcessComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Math/RandomStream.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

static double Sm(double A, double B, double V) { const double T = FMath::Clamp((V - A) / (B - A), 0., 1.); return T * T * (3 - 2 * T); }
static double Patch(double X, double Z, double Size) { return FMath::PerlinNoise2D(FVector2D(X / Size + 31.7, Z / Size - 12.3)); }

ARFLand::ARFLand() { Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root")); RootComponent = Root; Root->SetMobility(EComponentMobility::Static); }

double ARFLand::Height(double X, double Z) const
{
	const double P = 2 * Half / N, U0 = FMath::Clamp((X + Half) / P - .5, 0., N - 1.001), V0 = FMath::Clamp((Z + Half) / P - .5, 0., N - 1.001); const int32 I = U0, J = V0; const double F = U0 - I, G = V0 - J; const float* A = &H[J * N + I];
	return FMath::Lerp(FMath::Lerp((double)A[0], (double)A[1], F), FMath::Lerp((double)A[N], (double)A[N + 1], F), G);
}
double ARFLand::Forest(double X, double Z) const { const double P = 2 * Half / WN; const int32 I = FMath::Clamp<int32>((X + Half) / P, 0, WN - 1), J = FMath::Clamp<int32>((Z + Half) / P, 0, WN - 1); return Wood[J * WN + I] / 255.; }
FVector ARFLand::Normal(double X, double Z, double E) const { return FVector(Height(X - E, Z) - Height(X + E, Z), Height(X, Z - E) - Height(X, Z + E), 2 * E).GetSafeNormal(); }
bool ARFLand::Hit(double X, double Y, double Z) const
{
	for (int32 J = -1; J < 2; J++) for (int32 I = -1; I < 2; I++) if (const TArray<FRFSolid>* L = Solid.Find(FIntPoint(FMath::FloorToInt(X / 32) + I, FMath::FloorToInt(Z / 32) + J))) for (const FRFSolid& O : *L) if (Y < O.Y + O.H && FMath::Square(X - O.X) + FMath::Square(Z - O.Z) < O.R * O.R) return true;
	return false;
}

TArray<UStaticMesh*> ARFLand::Meshes(const TCHAR* Path) const
{
	IAssetRegistry& R = FModuleManager::LoadModuleChecked<FAssetRegistryModule>("AssetRegistry").Get(); R.ScanPathsSynchronous({ FString(Path) }); TArray<FAssetData> A; R.GetAssetsByPath(FName(Path), A, true); TArray<UStaticMesh*> O;
	A.Sort([](const FAssetData& P, const FAssetData& Q) { return P.AssetName.LexicalLess(Q.AssetName); });
	for (const FAssetData& D : A) if (UStaticMesh* M = Cast<UStaticMesh>(D.GetAsset())) O.Add(M);
	UE_LOG(LogTemp, Display, TEXT("RF meshes %s %d"), Path, O.Num()); return O;
}

void ARFLand::Build()
{
	const FString D = FPaths::ProjectDir() / TEXT("Data/"); FString T; FFileHelper::LoadFileToString(T, *(D + TEXT("dolomites.json"))); TSharedPtr<FJsonObject> O; if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(T), O) || !O) { UE_LOG(LogTemp, Fatal, TEXT("RF no course data")); return; }
	TArray<uint8> B; FFileHelper::LoadFileToArray(B, *(D + TEXT("land.r16"))); N = FMath::RoundToInt(FMath::Sqrt(B.Num() / 2.)); check(N > 1); const double Lo = O->GetNumberField(TEXT("lo")) - 50, Hi = O->GetNumberField(TEXT("hi")) + 50; H.SetNumUninitialized(N * N); const uint16* Q = (const uint16*)B.GetData(); for (int32 I = 0; I < N * N; I++) H[I] = Lo + (Hi - Lo) * Q[I] / 65535.;
	FFileHelper::LoadFileToArray(Wood, *(D + TEXT("dolomites_forest.r8"))); WN = FMath::RoundToInt(FMath::Sqrt((double)Wood.Num())); Len = O->GetNumberField(TEXT("len"));
	for (const auto& E : O->GetArrayField(TEXT("line"))) { const auto& A = E->AsArray(); Line.Add({ A[0]->AsNumber(), A[1]->AsNumber(), A[2]->AsNumber(), A[3]->AsNumber(), A[4]->AsNumber(), (int32)A[5]->AsNumber() }); }
	for (const auto& E : O->GetArrayField(TEXT("rocks"))) { const auto& A = E->AsArray(); Rocks.Add({ A[0]->AsNumber(), A[1]->AsNumber(), A[2]->AsNumber(), A[3]->AsNumber(), A[4]->AsNumber() }); }
	for (const auto& E : O->GetArrayField(TEXT("rings"))) { const auto& A = E->AsArray(); Rings.Add({ A[0]->AsNumber(), A[1]->AsNumber(), A[2]->AsNumber(), A[3]->AsNumber(), 0 }); }
	Light(); Ground(); Strew(); Hoops();
}

template<class C> static C* Add(AActor* A) { C* P = NewObject<C>(A); P->SetupAttachment(A->GetRootComponent()); return P; }

void ARFLand::Light()
{
	auto* Sun = Add<UDirectionalLightComponent>(this); Sun->SetMobility(EComponentMobility::Movable); Sun->SetWorldRotation(FRotator(-34, 26, 0)); Sun->Intensity = 115000; Sun->bUseTemperature = true; Sun->Temperature = 5900; Sun->LightSourceAngle = .53; Sun->bAtmosphereSunLight = true; Sun->bCastCloudShadows = true; Sun->CloudShadowStrength = .45; Sun->CloudShadowExtent = 12; Sun->CloudShadowMapResolutionScale = .2; Sun->CloudShadowRaySampleCountScale = .25; Sun->DynamicShadowDistanceMovableLight = 60000; Sun->RegisterComponent();
	auto* Air = Add<USkyAtmosphereComponent>(this); Air->SetMobility(EComponentMobility::Movable); Air->RegisterComponent();
	auto* Cloud = Add<UVolumetricCloudComponent>(this); Cloud->LayerBottomAltitude = 4.2; Cloud->LayerHeight = 5.5; if (UMaterialInterface* M = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst.m_SimpleVolumetricCloud_Inst"))) { Cloud->Material = M; TArray<FMaterialParameterInfo> Is; TArray<FGuid> Gs; M->GetAllScalarParameterInfo(Is, Gs); for (const auto& I : Is) { float V = 0; M->GetScalarParameterValue(I, V); UE_LOG(LogTemp, Display, TEXT("RF cloud %s %f"), *I.Name.ToString(), V); } } if (UMaterialInterface* Cm = Cloud->Material.LoadSynchronous()) { auto* I = UMaterialInstanceDynamic::Create(Cm, this); I->SetScalarParameterValue(TEXT("Cloud_GlobalCoverage"), .02f); I->SetScalarParameterValue(TEXT("Cloud_GlobalDensity"), .013f); Cloud->Material = I; } Cloud->ViewSampleCountScale = .5; Cloud->ShadowViewSampleCountScale = .35; Cloud->ReflectionViewSampleCountScaleValue = .2; Cloud->ShadowReflectionViewSampleCountScaleValue = .2; Cloud->RegisterComponent();
	auto* Sky = Add<USkyLightComponent>(this); Sky->SetMobility(EComponentMobility::Movable); Sky->bRealTimeCapture = true; Sky->Intensity = 1.8; Sky->RegisterComponent();
	auto* Fog = Add<UExponentialHeightFogComponent>(this); Fog->SetWorldLocation(U(0, 1400, 0)); Fog->FogDensity = .008; Fog->FogHeightFalloff = .02; Fog->SetVolumetricFog(true); Fog->SetVolumetricFogDistance(30000); Fog->RegisterComponent();
	auto* PP = Add<UPostProcessComponent>(this); PP->bUnbound = true; FPostProcessSettings& P = PP->Settings; P.bOverride_AutoExposureMethod = true; P.AutoExposureMethod = AEM_Histogram; P.bOverride_AutoExposureMinBrightness = P.bOverride_AutoExposureMaxBrightness = true; P.AutoExposureMinBrightness = 13; P.AutoExposureMaxBrightness = 15.5; P.bOverride_AutoExposureBias = true; P.AutoExposureBias = .45;
	P.bOverride_MotionBlurAmount = true; P.MotionBlurAmount = .45; P.bOverride_ColorSaturation = true; P.ColorSaturation = FVector4(1.1, 1.1, 1.1, 1); P.bOverride_VignetteIntensity = true; P.VignetteIntensity = .3; P.bOverride_FilmGrainIntensity = true; P.FilmGrainIntensity = .08; P.bOverride_BloomIntensity = true; P.BloomIntensity = .5; PP->RegisterComponent();
}

void ARFLand::Ground()
{
	UMaterialInterface* M = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Mat/M_Land.M_Land"));
	for (UStaticMesh* S : Meshes(TEXT("/Game/Terrain"))) { auto* C = Add<UStaticMeshComponent>(this); C->SetMobility(EComponentMobility::Static); C->SetStaticMesh(S); C->SetCollisionEnabled(ECollisionEnabled::NoCollision); if (M) for (int32 I = 0; I < S->GetStaticMaterials().Num(); I++) C->SetMaterial(I, M); C->RegisterComponent(); }
}

void ARFLand::Put(const TArray<UStaticMesh*>& M, const TArray<TArray<FTransform>>& At, double Far, bool bShadow)
{
	for (int32 I = 0; I < M.Num(); I++) if (At[I].Num()) { auto* C = Add<UInstancedStaticMeshComponent>(this); C->SetMobility(EComponentMobility::Static); C->SetStaticMesh(M[I]); C->SetCollisionEnabled(ECollisionEnabled::NoCollision); C->SetCastShadow(bShadow); if (Far > 0) C->SetCullDistances(Far * 80, Far * 100); C->RegisterComponent(); C->AddInstances(At[I], false, true); }
}

// stands a scanned thing on the ground, whatever its own origin and size
static FTransform Stand(UStaticMesh* M, const FVector& P, const FVector& Up, double Yaw, double Size, double Sink)
{
	const FBox B = M->GetBoundingBox(); const FVector C(B.GetCenter().X, B.GetCenter().Y, B.Min.Z + Sink * B.GetSize().Z); const FQuat Q = FQuat::FindBetweenNormals(FVector::UpVector, Up) * FQuat(FVector::UpVector, Yaw); return FTransform(Q, P - Q.RotateVector(C * Size), FVector(Size));
}

static double M_Tall(UStaticMesh* M) { return M->GetBoundingBox().GetSize().Z; }

void ARFLand::Strew()
{
	FRandomStream R(7); TArray<UStaticMesh*> Grass = Meshes(TEXT("/Game/Scans/grass")); Grass.RemoveAll([](UStaticMesh* M) { return !M->GetName().Contains(TEXT("medium")) || M->GetBoundingBox().GetSize().Z < 11; }); if (Grass.Num() > 10) Grass.SetNum(10); for (UStaticMesh* M : Grass) UE_LOG(LogTemp, Display, TEXT("RF clump %s %s cm"), *M->GetName(), *M->GetBoundingBox().GetSize().ToCompactString()); const TArray<UStaticMesh*> Shrub = Meshes(TEXT("/Game/Scans/shrub")), Stone = Meshes(TEXT("/Game/Scans/stone")), Big = Meshes(TEXT("/Game/Scans/boulder")), Fir = Meshes(TEXT("/Game/Scans/tree/fir_tree_01")), Tree = Fir.Num() ? Fir : Meshes(TEXT("/Game/Scans/tree"));
	auto Lists = [](const TArray<UStaticMesh*>& M) { TArray<TArray<FTransform>> L; L.SetNum(M.Num()); return L; };
	auto Tall = [](UStaticMesh* M) { return M->GetBoundingBox().GetSize().Z / 100.; }; auto Wide = [](UStaticMesh* M) { const FVector S = M->GetBoundingBox().GetSize(); return FMath::Max(S.X, S.Y) / 200.; };
	auto Block = [this](double X, double Y, double Z, double Rad, double Tl) { Solid.FindOrAdd(FIntPoint(FMath::FloorToInt(X / 32), FMath::FloorToInt(Z / 32))).Add({ X, Y, Z, Rad, Tl }); };
	int32 Count[5] = {};
	// a hundred metres of course at a time, so what is behind you or far off costs nothing
	for (double A = From - 300; A < To + 600; A += 100)
	{
		auto G = Lists(Grass), B = Lists(Shrub), T = Lists(Stone); int32 I0 = 0; while (I0 < Line.Num() - 20 && Line[I0].S < A) I0++; const FRFPoint& P = Line[I0]; const FRFPoint& Q = Line[I0 + 16]; const double L = FMath::Max(1., FMath::Sqrt(FMath::Square(Q.X - P.X) + FMath::Square(Q.Z - P.Z))), Dx = (Q.X - P.X) / L, Dz = (Q.Z - P.Z) / L;
		auto Spot = [&](double Wd, double& X, double& Z, double& O) { const double F = R.FRandRange(0, L); O = R.FRandRange(-Wd, Wd); X = P.X + Dx * F - Dz * O; Z = P.Z + Dz * F + Dx * O; };
		double X, Z, O;
		if (Grass.Num()) for (int32 K = 0; K < 7000; K++) { Spot(85, X, Z, O); if (R.FRand() < Sm(12, 85, FMath::Abs(O))) continue; const FVector Nm = Normal(X, Z); if (Nm.Z < .78 || Patch(X, Z, 23) + .5 * Patch(X, Z, 7) < -.05) continue; const int32 M = R.RandHelper(Grass.Num()); G[M].Add(Stand(Grass[M], U(X, Height(X, Z) - .03, Z), Nm, R.FRand() * 6.283, (.32 + .38 * R.FRand()) * 100 / FMath::Max(8., M_Tall(Grass[M])), 0)); Count[0]++; }
		if (Shrub.Num()) for (int32 K = 0; K < 700; K++) { Spot(130, X, Z, O); if (FMath::Abs(O) < 9) continue; const FVector Nm = Normal(X, Z); const double D = Patch(X, Z, 60) + .7 * Patch(X, Z, 19); if (Nm.Z < .68 || D < R.FRandRange(-.55, .2)) continue; const int32 M = R.RandHelper(Shrub.Num()); B[M].Add(Stand(Shrub[M], U(X, Height(X, Z) - .08, Z), FMath::Lerp(Nm, FVector::UpVector, .5).GetSafeNormal(), R.FRand() * 6.283, (.7 + 1.5 * FMath::Square(R.FRand())) / FMath::Max(.2, Tall(Shrub[M])), 0)); Count[1]++; }
		// dense scrub on the slopes further out, taller the further it is from the line
		auto Wild = Lists(Shrub); if (Shrub.Num()) for (int32 K = 0; K < 7000; K++) { Spot(480, X, Z, O); if (FMath::Abs(O) < 45) continue; const FVector Nm = Normal(X, Z); const double D = Patch(X, Z, 90) + .8 * Patch(X, Z, 27); if (Nm.Z < .66 || D < R.FRandRange(-.45, .25) || Height(X, Z) > 2850 + 250 * D) continue; const int32 M = R.RandHelper(Shrub.Num()); Wild[M].Add(Stand(Shrub[M], U(X, Height(X, Z) - .15, Z), FMath::Lerp(Nm, FVector::UpVector, .6).GetSafeNormal(), R.FRand() * 6.283, (1.8 + 3.2 * FMath::Square(R.FRand())) / FMath::Max(.2, Tall(Shrub[M])), 0)); Count[1]++; }
		Put(Shrub, Wild, 1500, false);
		// loose groups of small conifers, clear of the line
		auto Pine = Lists(Tree); int32 Pn = 0; if (Tree.Num()) for (int32 K = 0; K < 1300; K++) { Spot(520, X, Z, O); if (FMath::Abs(O) < 38 || Normal(X, Z).Z < .70 || Patch(X, Z, 120) + .7 * Patch(X, Z, 31) < R.FRandRange(-.25, .45) || Height(X, Z) > 2780 + 160 * Patch(X, Z, 70)) continue;
			double Near = 1e9; for (int32 I = FMath::Max(0, I0 - 200); I < FMath::Min(Line.Num(), I0 + 200); I++) Near = FMath::Min(Near, FMath::Square(Line[I].X - X) + FMath::Square(Line[I].Z - Z)); if (Near < 30 * 30) continue;
			const int32 M = R.RandHelper(Tree.Num()); const double Tl = 3 + 10 * R.FRand() * R.FRand() + 2 * R.FRand(), Y = Height(X, Z) - .12; Pine[M].Add(Stand(Tree[M], U(X, Y, Z), FVector::UpVector, R.FRand() * 6.283, Tl / FMath::Max(.5, Tall(Tree[M])), 0)); Block(X, Y, Z, .5, Tl * .9); Count[3]++; Pn++; }
		UE_LOG(LogTemp, Display, TEXT("RF pines at %.0f: %d"), A, Pn); Put(Tree, Pine, 0, true);
		if (Stone.Num()) for (int32 K = 0; K < 420; K++) { Spot(150, X, Z, O); if (Patch(X, Z, 40) < R.FRandRange(-.4, .5)) continue; const int32 M = R.RandHelper(Stone.Num()); const double Sz = .15 + 1.5 * FMath::Pow(R.FRand(), 5) * (FMath::Abs(O) > 14); T[M].Add(Stand(Stone[M], U(X, Height(X, Z), Z), Normal(X, Z), R.FRand() * 6.283, Sz / FMath::Max(.05, Wide(Stone[M])), .3)); Count[2]++; }
		Put(Grass, G, 420, false); Put(Shrub, B, 1500, true); Put(Stone, T, 1200, true);
	}
	// the pines of the real forest map, never within reach of the line
	if (Tree.Num())
	{
		auto T = Lists(Tree); TSet<FIntPoint> Seen;
		for (int32 I = 0; I < Line.Num(); I += 5) { if (Line[I].S < From - 400 || Line[I].S > To + 1500) continue; const int32 Ci = FMath::FloorToInt(Line[I].X / 7), Cj = FMath::FloorToInt(Line[I].Z / 7);
			for (int32 J = -70; J <= 70; J++) for (int32 E = -70; E <= 70; E++) { const FIntPoint C(Ci + E, Cj + J); bool bIn; Seen.Add(C, &bIn); if (bIn) continue; const FRandomStream Q(HashCombine(GetTypeHash(C.X), GetTypeHash(C.Y))); const double X = (C.X + Q.FRand()) * 7, Z = (C.Y + Q.FRand()) * 7; if (Forest(X, Z) < .3 + .5 * Q.FRand() || Normal(X, Z).Z < .62) continue;
				double Near = 1e9; for (int32 K = FMath::Max(0, I - 90); K < FMath::Min(Line.Num(), I + 90); K++) Near = FMath::Min(Near, FMath::Square(Line[K].X - X) + FMath::Square(Line[K].Z - Z)); if (Near < 15 * 15) continue;
				const int32 M = Q.RandHelper(Tree.Num()); const double Tl = 9 + 12 * Q.FRand(), Y = Height(X, Z) - .15; T[M].Add(Stand(Tree[M], U(X, Y, Z), FVector::UpVector, Q.FRand() * 6.283, Tl / FMath::Max(.5, Tall(Tree[M])), 0)); Block(X, Y, Z, .5, Tl * .9); Count[3]++; } }
		Put(Tree, T, 0, true);
	}
	// the standing rocks you race between: same places and sizes as in the web game
	if (Big.Num()) { auto T = Lists(Big); for (int32 I = 0; I < Rocks.Num(); I++) { const FRFSolid& K = Rocks[I]; const int32 M = I % Big.Num(); FTransform F = Stand(Big[M], U(K.X, FMath::Min(K.Y, Height(K.X, K.Z)) - 1, K.Z), FVector::UpVector, I * 2.4, K.R / FMath::Max(.1, Wide(Big[M])), .06); F.SetScale3D(F.GetScale3D() * FVector(1, 1, FMath::Clamp(K.H / (Tall(Big[M]) * F.GetScale3D().Z), .8, 2.2))); T[M].Add(F); Block(K.X, K.Y, K.Z, K.R * .72, K.H * .9); Count[4]++; } Put(Big, T, 0, true); }
	UE_LOG(LogTemp, Display, TEXT("RF grass %d shrubs %d stones %d trees %d rocks %d"), Count[0], Count[1], Count[2], Count[3], Count[4]);
}

void ARFLand::Hoops()
{
	UStaticMesh* Rod = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder")); UMaterialInterface* C[2] = { LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Mat/M_RingA.M_RingA")), LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Mat/M_RingB.M_RingB")) }; if (!Rod) return;
	TArray<FTransform> T[2]; for (const FRFSolid& G : Rings) { int32 I = 0; while (I < Line.Num() - 5 && FMath::Square(Line[I].X - G.X) + FMath::Square(Line[I].Z - G.Z) > 100) I++; const FVector D = (U(Line[I + 4].X, 0, Line[I + 4].Z) - U(Line[I].X, 0, Line[I].Z)).GetSafeNormal(), Sd = FVector::CrossProduct(FVector::UpVector, D), O = U(G.X, G.Y, G.Z); const double Rd = G.R * .5 * 100; 
		for (int32 K = 0; K < 48; K++) { const double A = K * PI / 24, B = A + PI / 24; const FVector P = O + (Sd * FMath::Cos(A) + FVector::UpVector * FMath::Sin(A)) * Rd, Q = O + (Sd * FMath::Cos(B) + FVector::UpVector * FMath::Sin(B)) * Rd; T[(K / 6) % 2].Add(FTransform(FQuat::FindBetweenNormals(FVector::UpVector, (Q - P).GetSafeNormal()), (P + Q) / 2, FVector(.9, .9, (Q - P).Size() / 100 * 1.04))); } }
	for (int32 I = 0; I < 2; I++) { auto* M = Add<UInstancedStaticMeshComponent>(this); M->SetStaticMesh(Rod); if (C[I]) M->SetMaterial(0, C[I]); M->SetCollisionEnabled(ECollisionEnabled::NoCollision); M->RegisterComponent(); M->AddInstances(T[I], false, true); }
}
