// Razorfall: the land, the plants on it, the light over it, and the pilot who flies down it. All built from code when the game starts
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/HUD.h"
#include "RFGame.generated.h"

struct FRFPoint { double X, Y, Z, S, W; int32 K; };   // the web game's axes: x east, y up, z south, metres
struct FRFSolid { double X, Y, Z, R, H; };

UCLASS() class ARFGameMode : public AGameModeBase { GENERATED_BODY() public: ARFGameMode(); virtual void StartPlay() override; };

UCLASS() class ARFLand : public AActor
{
	GENERATED_BODY()
public:
	ARFLand();
	void Build();
	double Height(double X, double Z) const;
	double Forest(double X, double Z) const;
	FVector Normal(double X, double Z, double E = 3) const;
	bool Hit(double X, double Y, double Z) const;
	static FVector U(double X, double Y, double Z) { return FVector(X, Z, Y) * 100.; }
	TArray<FRFPoint> Line; TArray<FRFSolid> Rocks, Rings; double Len = 0, From = 760, To = 4350;
private:
	void Light(); void Ground(); void Strew(); void Hoops();
	void Put(const TArray<class UStaticMesh*>& M, const TArray<TArray<FTransform>>& At, double Far, bool bShadow);
	TArray<class UStaticMesh*> Meshes(const TCHAR* Path) const;
	TArray<float> H; int32 N = 0; double Half = 7000; TArray<uint8> Wood; int32 WN = 2048;
	TMap<FIntPoint, TArray<FRFSolid>> Solid;
	UPROPERTY() TObjectPtr<class USceneComponent> Root;
};

UCLASS() class ARFPilot : public APawn
{
	GENERATED_BODY()
public:
	ARFPilot();
	virtual void Tick(float Dt) override;
	void Start(ARFLand* L);
	double X = 0, Y = 0, Z = 0, Yaw = 0, Gam = 0, Bank = 0, V = 156, S = 0, T = 0, Burn = 0, Boost = 0, Clock = 0; int32 Idx = 0, Ring = 0, Hits = 0, Charge = 3; int32 State = 0; double Dead = 0;
private:
	void Step(double Dt, double Ix, bool bBoost); double Bot() const; void See(double Dt); FRFPoint At(double Along) const;
	UPROPERTY() TObjectPtr<ARFLand> Land; UPROPERTY() TObjectPtr<class UStaticMeshComponent> Body; UPROPERTY() TObjectPtr<class UCameraComponent> Cam;
	FVector Eye = FVector::ZeroVector; double CamYaw = 0; bool bBot = false, bWas = false; TArray<double> Shots; int32 Shot = 0; double Quit = 0; FString ShotDir;
};

UCLASS() class ARFHUD : public AHUD { GENERATED_BODY() public: virtual void DrawHUD() override; };
