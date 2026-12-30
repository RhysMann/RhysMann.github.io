// The flight: the web game's own rules and numbers, so it plays the same. Left and right are yours, height is automatic, nothing steers you round bends
#include "RFGame.h"
#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "GameFramework/WorldSettings.h"
#include "GameFramework/PlayerController.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "UnrealClient.h"

static constexpr double PACE = 1.9, BURN = 2 * PACE; static constexpr int32 RINGS = 3;
static double Wrap(double A) { return FMath::Atan2(FMath::Sin(A), FMath::Cos(A)); }

ARFGameMode::ARFGameMode() { DefaultPawnClass = ARFPilot::StaticClass(); HUDClass = ARFHUD::StaticClass(); }
void ARFGameMode::StartPlay() { ARFLand* L = GetWorld()->SpawnActor<ARFLand>(); L->Build(); Super::StartPlay(); for (TActorIterator<ARFPilot> I(GetWorld()); I; ++I) I->Start(L); }

ARFPilot::ARFPilot()
{
	PrimaryActorTick.bCanEverTick = true; RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root")); Body = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Body")); Body->SetupAttachment(RootComponent); Body->SetCollisionEnabled(ECollisionEnabled::NoCollision); Body->SetMobility(EComponentMobility::Movable);
	Cam = CreateDefaultSubobject<UCameraComponent>(TEXT("Cam")); Cam->SetupAttachment(RootComponent); Cam->SetUsingAbsoluteLocation(true); Cam->SetUsingAbsoluteRotation(true); Cam->FieldOfView = 94;
}

FRFPoint ARFPilot::At(double A) const { int32 I = Idx; const auto& L = Land->Line; while (I < L.Num() - 2 && L[I + 1].S < A) I++; const FRFPoint &P = L[I], &Q = L[I + 1]; const double F = FMath::Clamp((A - P.S) / FMath::Max(.01, Q.S - P.S), 0., 1.); return { FMath::Lerp(P.X, Q.X, F), FMath::Lerp(P.Y, Q.Y, F), FMath::Lerp(P.Z, Q.Z, F), A, P.W, P.K }; }

void ARFPilot::Start(ARFLand* L)
{
	Land = L; if (!Body->GetStaticMesh()) Body->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Pilot/pilot/StaticMeshes/pilot.pilot"))); Idx = 0; while (L->Line[Idx].S < L->From) Idx++; const FRFPoint P = L->Line[Idx], Q = L->Line[Idx + 6];
	X = P.X; Y = P.Y; Z = P.Z; Yaw = CamYaw = FMath::Atan2(Q.X - P.X, -(Q.Z - P.Z)); Gam = FMath::Atan2(Q.Y - P.Y, FMath::Sqrt(FMath::Square(Q.X - P.X) + FMath::Square(Q.Z - P.Z))); Bank = 0; V = 156; T = Burn = Boost = Clock = Dead = 0; State = 0; Hits = 0; Charge = RINGS; Eye = FVector::ZeroVector; Ring = 0; S = P.S;
	while (Ring < L->Rings.Num() && [&] { double B = 1e18, A = 0; for (const FRFPoint& O : L->Line) { const double D = FMath::Square(O.X - L->Rings[Ring].X) + FMath::Square(O.Z - L->Rings[Ring].Z); if (D < B) { B = D; A = O.S; } } return A < S + 30; }()) Ring++;
	const TCHAR* C = FCommandLine::Get(); bBot = FParse::Param(C, TEXT("RFBot")); FString Sh; if (Shots.IsEmpty() && FParse::Value(C, TEXT("RFShots="), Sh, false)) { TArray<FString> A; Sh.ParseIntoArray(A, TEXT(",")); for (const FString& E : A) Shots.Add(FCString::Atod(*E)); FParse::Value(C, TEXT("RFDir="), ShotDir); }
}

// a pilot for testing: aims at the line ahead, no quicker hands than a person
double ARFPilot::Bot() const { const FRFPoint Q = At(S + 14 + V * .6); return FMath::Clamp(Wrap(FMath::Atan2(Q.X - X, -(Q.Z - Z)) - Yaw) * 2.6, -1., 1.); }

void ARFPilot::Step(double Dt, double Ix, bool bGo)
{
	const auto& P = Land->Line; T += Dt; const int32 I = FMath::Min(Idx, P.Num() - 16);
	Bank += (Ix * 1.22 - Bank) * (1 - FMath::Exp(-Dt * 7 * FMath::Max(1., V / 129))); Yaw += FMath::Clamp(FMath::Max(34., V * V * .0068) * FMath::Sin(Bank) / V, -1.2, 1.2) * Dt;
	// on a straight, and only there, a wing left alone stops wandering
	{ auto Hd = [&](int32 K) { return FMath::Atan2(P[K + 3].X - P[K].X, P[K].Z - P[K + 3].Z); }; double Kk = 0; for (int32 K = I; K < I + 11; K += 2) Kk = FMath::Max(Kk, FMath::Abs(Wrap(Hd(FMath::Min(K + 3, P.Num() - 4)) - Hd(FMath::Min(K, P.Num() - 4)))) / 45); const double Still = 1 - FMath::Clamp((Kk * V - .12) / .12, 0., 1.); Yaw += Still * (1 - FMath::Min(1., FMath::Abs(Ix) * .8)) * FMath::Clamp(Wrap(Hd(I) - Yaw) * 1.5, -.4, .4) * Dt; }
	// automatic height
	{ const FRFPoint &A = P[I], &B = P[I + 1], Q = At(FMath::Min(Land->Len, A.S + 12 + V * .38)); const double L = FMath::Max(.1, FMath::Sqrt(FMath::Square(B.X - A.X) + FMath::Square(B.Z - A.Z))), Off = FMath::Abs((X - A.X) * (B.Z - A.Z) - (Z - A.Z) * (B.X - A.X)) / L, Far = FMath::Clamp((Off - 45) / 45, 0., 1.), F = FMath::Clamp(((X - A.X) * (B.X - A.X) + (Z - A.Z) * (B.Z - A.Z)) / L / L, 0., 1.); S = FMath::Lerp(A.S, B.S, F);
	  double G = FMath::Atan2(Q.Y - Y, FMath::Max(20., FMath::Sqrt(FMath::Square(Q.X - FMath::Lerp(A.X, B.X, F)) + FMath::Square(Q.Z - FMath::Lerp(A.Z, B.Z, F))))); if (Far > 0) { double Need = -9; for (double E : { .12, .3, .55, .85 }) { const double K = 8 + V * E, Ax = X + FMath::Sin(Yaw) * K, Az = Z - FMath::Cos(Yaw) * K; Need = FMath::Max(Need, FMath::Atan2(Land->Height(Ax, Az) + (Land->Forest(Ax, Az) > .12 ? 32 : 11) - Y, K)); } G = FMath::Max(FMath::Lerp(G, Need, Far), Need); }
	  Gam += (FMath::Clamp(G, -1.2, .6) - Gam) * (1 - FMath::Exp(-Dt * 9)); }
	if (bGo && Charge >= RINGS && Burn <= 0) { Charge = 0; Burn = BURN; V += 14; } const double On = Burn > 0; Burn = FMath::Max(0., Burn - Dt); Boost += (On - Boost) * (1 - FMath::Exp(-Dt * 7));
	const double Hurry = 1 + .5 * FMath::Clamp(P[I].S / Land->Len, 0., 1.); V += (-9.81 * FMath::Sin(Gam) * 1.12 - .00108 * V * V * (1 + .25 * FMath::Abs(Bank)) + FMath::Max(17 * FMath::Clamp(-Gam / .4, 0., 1.), 24.8 * Hurry + 9.81 * 1.12 * FMath::Sin(Gam)) + 44 * Boost) * Dt; V = FMath::Clamp(V, 26., 240.);
	const double Px = X, Pz = Z, Cg = FMath::Cos(Gam) * V * Dt; X += FMath::Sin(Yaw) * Cg; Z -= FMath::Cos(Yaw) * Cg; Y += FMath::Sin(Gam) * V * Dt; const double G = Land->Height(X, Z); if (P[I].W < .5 && Y < G + 3.2 && Y > G - 6) { Y += FMath::Min(G + 3.2 - Y, 90 * Dt); Y = FMath::Max(Y, G + 1.6); Gam = FMath::Max(Gam, 0.); }
	const double Away = FMath::Sqrt(FMath::Square(X - P[I].X) + FMath::Square(Z - P[I].Z)); if (T > 1.2 && (Y < G + 1 || Land->Hit(X, Y, Z) || Away > 300)) { State = 1; UE_LOG(LogTemp, Display, TEXT("RF crash at %.0f m, rings %d"), S, Hits); return; }
	while (Idx < P.Num() - 2 && (X - P[Idx + 1].X) * (P[Idx + 1].X - P[Idx].X) + (Z - P[Idx + 1].Z) * (P[Idx + 1].Z - P[Idx].Z) > 0) Idx++;
	if (Ring < Land->Rings.Num()) { const FRFSolid& R = Land->Rings[Ring]; const FVector2D D = FVector2D(X - Px, Z - Pz).GetSafeNormal(); if ((X - R.X) * D.X + (Z - R.Z) * D.Y >= 0 && FVector2D(X - R.X, Z - R.Z).Size() < 200) { if (FVector(X - R.X, Y - R.Y, Z - R.Z).Size() < R.R + 5) { Hits++; if (Burn <= 0 && Charge < RINGS) Charge++; } Ring++; } }
	if (S > Land->To) { State = 2; UE_LOG(LogTemp, Display, TEXT("RF finish %.2f s, rings %d, %.0f m/s"), Clock, Hits, V); }
}

void ARFPilot::See(double Dt)
{
	const FVector P = ARFLand::U(X, Y, Z), F(FMath::Sin(Yaw) * FMath::Cos(Gam), -FMath::Cos(Yaw) * FMath::Cos(Gam), FMath::Sin(Gam)); SetActorLocation(P);
	// the pilot model lies nose forward along its own -Y after import, belly down
	const FQuat Q = FRotationMatrix::MakeFromXZ(F, FVector::UpVector).ToQuat() * FQuat(FVector::ForwardVector, -Bank * .9 + .022 * FMath::Sin(Clock * 5.1) + .012 * FMath::Sin(Clock * 11.7)) * FQuat(FVector::RightVector, .014 * FMath::Sin(Clock * 6.7 + 1)) * FQuat(FVector::UpVector, HALF_PI); Body->SetWorldRotation(Q); Body->SetWorldLocation(P);
	CamYaw += Wrap(Yaw - CamYaw) * (1 - FMath::Exp(-Dt * 9)); const FVector B(FMath::Sin(CamYaw), -FMath::Cos(CamYaw), 0); FVector E = P - B * (212 + 40 * Boost) + FVector::UpVector * 92; const FVector M = E / 100; E.Z = FMath::Max(E.Z, (Land->Height(M.X, M.Y) + 1.1) * 100); Cam->SetWorldLocation(E);
	FRotator R = (P + F * 900 + FVector::UpVector * 10 - E).Rotation(); R.Roll = FMath::RadiansToDegrees(Bank) * .28; Cam->SetWorldRotation(R); Cam->SetFieldOfView(94 + 12 * Boost);
}

void ARFPilot::Tick(float Dt)
{
	Super::Tick(Dt); if (!Land) return; const double D = FMath::Min<double>(Dt, .05); APlayerController* C = Cast<APlayerController>(GetController()); double Ix = 0; bool bGo = false;
	if (C) { Ix = (C->IsInputKeyDown(EKeys::Right) || C->IsInputKeyDown(EKeys::D)) - (C->IsInputKeyDown(EKeys::Left) || C->IsInputKeyDown(EKeys::A)); if (!Ix) Ix = C->GetInputAnalogKeyState(EKeys::Gamepad_LeftX); if (FMath::Abs(Ix) < .12) Ix = 0; const bool bNow = C->IsInputKeyDown(EKeys::SpaceBar) || C->IsInputKeyDown(EKeys::Gamepad_FaceButton_Bottom); bGo = bNow && !bWas; bWas = bNow; }
	if (bBot) Ix = Bot();
	if (State == 0) { Clock += D; double L = D * PACE; bool b = bGo; while (L > 1e-9 && State == 0) { const double H = FMath::Min(L, 1. / 120); Step(H, Ix, b); b = false; L -= H; } } else { Dead += D; if (bGo || (bBot && Dead > 1 && Shots.IsEmpty())) { Start(Land); } }
	See(D);
	// pictures for checking: hold still at each mark until the light and detail have settled
	if (Shot < Shots.Num() && (S >= Shots[Shot] || State)) { CustomTimeDilation = 1; if (Quit == 0) GetWorld()->GetWorldSettings()->SetTimeDilation(.0001f); Quit++; if (Quit == 90) FScreenshotRequest::RequestScreenshot(ShotDir / FString::Printf(TEXT("s%d.png"), Shot), false, false); if (Quit > 100) { UE_LOG(LogTemp, Display, TEXT("RF shot %d at %.0f, %.0f ms a frame"), Shot, S, Dt * 1000 / FMath::Max(.00001f, GetWorld()->GetWorldSettings()->TimeDilation)); Quit = 0; Shot++; GetWorld()->GetWorldSettings()->SetTimeDilation(1); if (Shot == Shots.Num()) FPlatformMisc::RequestExit(false); } }
}

void ARFHUD::DrawHUD()
{
	Super::DrawHUD(); const ARFPilot* P = Cast<ARFPilot>(GetOwningPawn()); if (!P || !Canvas) return; UFont* F = GEngine->GetLargeFont(); const float H = Canvas->SizeY, K = H / 540;
	DrawText(FString::Printf(TEXT("%d km/h"), (int32)FMath::RoundToInt32(P->V * 1.9 * 3.6)), FLinearColor::White, 24 * K, H - 46 * K, F, 1.4 * K); DrawText(FString::Printf(TEXT("%d   %.2f"), P->Hits, P->Clock), FLinearColor(1, .8, .1), Canvas->SizeX - 130 * K, 20 * K, F, 1.2 * K);
	const TCHAR* M = P->State == 1 ? TEXT("CRASHED   press space") : P->State == 2 ? TEXT("FINISH   press space") : P->Charge >= 3 ? TEXT("BOOST  space") : TEXT(""); DrawText(M, FLinearColor(.8, 1, .1), Canvas->SizeX / 2 - 80 * K, H - 46 * K, F, 1.2 * K);
}
